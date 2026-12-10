# Plan: Lista de desejos (wishlist)

**Origem**: /ecc:plan em 2026-12-10 — APROVADO ("pode sim")
**Branch**: lista-desejos (criada da main após o commit 7323dc1; main local ainda NÃO enviada ao GitHub)
**Complexidade**: Média

## Para retomar
Leia este arquivo, veja a primeira caixa `[ ]` em "Progresso" e continue dali.
Supabase project_id `aymueopgbwossrtgizxc`. Hook "Fact-Forcing Gate": antes de criar arquivo, dizer quem chama,
que não existe outro igual, dados lidos/gravados e citar o pedido do usuário.

## Resumo
O usuário marca cartas que quer ("Quero essa" na busca), vê tudo em /desejos, remove ou marca como conseguida,
e pode deixar a lista pública (/desejos/:userId abre sem login).

## Decisões
- Visibilidade fica numa tabela própria `wishlist_settings (id = user_id, is_public)`, e não em `profiles`,
  porque `anon` não lê `profiles`. A policy de `wishlist` para `anon` usa `exists(... wishlist_settings.is_public)`.
- `id` = user_id permite reaproveitar `useFicharioVisibility({ table: 'wishlist_settings' })` sem mudar o hook,
  já que ele faz `.eq('id', …)`. A linha é criada na 1ª visita (upsert).
- "Conseguida" = coluna `obtained_at timestamptz` (null = ainda falta). Itens conseguidos vão para uma seção separada.
- Sem duplicata: `unique (user_id, tcgdex_id)`. "Quero essa" numa carta que já está na lista avisa "Já está na lista".
- Página pública sem login não mostra o nome do dono, porque `anon` não lê `profiles`. Logado mostra "Desejos de {nome}".

## Padrões a seguir
| Categoria | Fonte | Padrão |
|---|---|---|
| Acesso a dados | `src/lib/decks.js:36-60` | funções async que devolvem `{ error }` / `null`; `.select()` após escrita para confirmar |
| RLS | policies de `decks` | `*_own` com `(select auth.uid()) = user_id` para authenticated; `*_select_public_anon` só leitura |
| Visibilidade | `src/hooks/useFicharioVisibility.js` | param `table`; confirmação antes de trocar |
| Destino da busca | `CardSearch.jsx:72-90` `choose()` + `getCardDetails` | prefill com tcgdexId, name, image_url, collection, rarity |
| Rotas | `src/App.jsx:25-26` | rota pública fora do `AuthGuard`, rota do dono dentro |
| Menu | `src/components/TopNav.jsx:46-49` | item `{ label, icon, to, active }` |
| Testes | — | não há testes no projeto; a verificação é `npx vite build` + navegador |

## Arquivos
| Arquivo | Ação | Por quê |
|---|---|---|
| migração `add_wishlist` | CREATE | tabelas `wishlist`, `wishlist_settings`, RLS, índices |
| `src/lib/wishlist.js` | CREATE | listWishlist, addToWishlist, removeFromWishlist, setObtained, updateNote, getOrCreateSettings |
| `src/components/CardSearch.jsx` | UPDATE | botão "⭐ Quero essa" em cada variante (só logado) |
| `src/pages/WishlistPage.jsx` | CREATE | /desejos (dono) e /desejos/:userId (público) |
| `src/App.jsx` | UPDATE | rotas |
| `src/components/TopNav.jsx` | UPDATE | item "Desejos" ⭐ |
| `CLAUDE.md`, `docs/CODEMAPS/*` | UPDATE | documentar |

## Progresso
- [x] **W1 Banco** (FEITO: migração add_wishlist aplicada) (apply_migration `add_wishlist`):
  - `wishlist (id uuid pk default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, tcgdex_id text not null check (formato igual card_prices), name text not null check (length <= 120), image_url text check (length <= 500), collection text, rarity text, note text check (length <= 500), obtained_at timestamptz, created_at timestamptz default now(), unique (user_id, tcgdex_id))` + índice em user_id
  - `wishlist_settings (id uuid pk references auth.users on delete cascade default auth.uid(), is_public boolean not null default false)`
  - RLS wishlist: select/insert/update/delete own (authenticated); select para anon e authenticated quando `exists (select 1 from wishlist_settings s where s.id = wishlist.user_id and s.is_public)`
  - RLS settings: select own ou is_public (authenticated), select is_public (anon), insert/update own; revogar truncate
  - Se a aprovação for recusada: salvar em `docs/sql/add_wishlist.sql` para o usuário rodar
- [x] **W2** (FEITO) `src/lib/wishlist.js`** no estilo de `lib/decks.js`
- [x] **W3 CardSearch** (FEITO: botão no painel da carta expandida, 1 por carta, não por idioma): botão "⭐ Quero essa" ao lado de cada variante; estados "Adicionando…" / "✓ Na lista" / "Já está na lista"; só aparece com sessão
- [x] **W4 WishlistPage** (FEITO): grade de cartas (imagem, nome, coleção, observação editável); ações Remover (ConfirmDialog) e "Consegui" / "Desfazer"; abas ou seções "Falta (N)" / "Conseguidas (N)"; botão Público/Privado com `useFicharioVisibility` + "Copiar link"; visitante só lê; layout PC e celular; todas as classes com `dark:`
- [x] **W5 Rotas + menu** (FEITO): `/desejos` (AuthGuard), `/desejos/:userId` (pública); item no TopNav
- [x] **W6 Verificação** (FEITO: navegador ok; react-reviewer e database-reviewer rodados; correções aplicadas; migração harden_wishlist aplicada — update só em obtained_at/note/is_public, imagem só assets.tcgdex.net)
- [x] **W7 Docs** (FEITO): CLAUDE.md e docs/CODEMAPS; avisar o usuário

## Riscos
| Risco | Probabilidade | Mitigação |
|---|---|---|
| Migração recusada na aprovação | Média | SQL salvo em docs/sql para o usuário rodar |
| Lista privada vazar para anon | Baixa | policy anon depende de settings.is_public; testar deslogado com lista privada e pública |
| `image_url` externa arbitrária | Baixa | só renderizada em `<img>`; check de tamanho; vem da TCGdex via getCardDetails |
| Busca usada dentro do Excesso/deck (target) | Média | "Quero essa" é um botão separado e não altera o `choose()` existente |

## Opcional (não incluído; só se o usuário pedir)
- Valor de mercado de cada desejo e total "quanto falta gastar" (reaproveita lib/prices.js)
- Ao marcar "Consegui", oferecer cadastrar a carta na Pokédex/Excesso
