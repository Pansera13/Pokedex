# Plan: Estatísticas da coleção e conquistas (PKX-4)

**Origem**: /ecc:plan em 2026-12-10 — APROVADO ("pode sim")
**Notion**: "Pokédex TCG — Ideias" → PKX-4 (este) e PKX-9 (Home como painel, ainda não feito)
**Branch**: estatisticas (criada após o commit f31a0d3 da lista de desejos)
**Complexidade**: Média — sem migração de banco

## Para retomar
Leia este arquivo, veja a primeira caixa `[ ]` em "Progresso" e continue dali.
Hook "Fact-Forcing Gate": antes de criar arquivo, dizer quem chama, que não existe outro igual,
dados lidos/gravados e citar o pedido do usuário.

## Decisões
- **Sem tabela nova.** Estatísticas e conquistas são calculadas na hora a partir de `cards`, `folhas.slots`,
  `decks/deck_cards` e `wishlist`. Conquista não guarda data de desbloqueio (mostra progresso "7/10").
- **% da Pokédex** (decisão do usuário: "Coleção toda") = Pokémon distintos na coleção inteira (Pokédex + fichários + Excesso; espaço sem pokemon_id usa o nome da observação "Bulbasaur · 166/165") ÷ 1025 (e por região via `src/data/pokemon.json`,
  9 regiões; mesma lista de `FilterPanel.jsx`).
- **Raridade e idioma** contam a coleção inteira: Pokédex + fichários + Excesso (× quantidade), igual ao
  valor da coleção. Para não duplicar código, `loadItems` sai de `CollectionValue.jsx` para `src/lib/collection.js`.
- **Gráfico por mês**: só `cards.created_at` (espaços de fichário não têm data). Últimos 12 meses,
  barras em CSS/Tailwind (o projeto não tem biblioteca de gráfico; não adicionar uma).
- **Onde mostrar**: ProfilePage agora (seções "Estatísticas" e "Conquistas"). Componentes separados para a
  Home reaproveitar quando o PKX-9 for feito.

## Medalhas (escolhidas pelo usuário: região, % da Pokédex, coleções completas, cartas por mês)
| Grupo | Medalhas | Regra |
|---|---|---|
| Pokédex | 10%, 25%, 50%, 75%, 100% | Pokémon distintos na coleção toda ÷ 1025 |
| Regiões | Kanto … Paldea completo (9) | todos os Pokémon da região na coleção toda |
| Coleções | "{nome da coleção} completa" (uma por coleção que o usuário tem) | cartas distintas (tcgdex_id) com número ≤ `cardCount.official` do set na TCGdex; set = tcgdex_id até o último "-" |
| Cartas por mês | 10, 50, 100 cartas num mês | melhor mês de `cards.created_at` |
Tamanho dos sets: `GET /v2/pt/sets/{id}` (fallback `en`), cache 7 dias no localStorage. Sem tcgdex_id salvo, o id é lido da imagem oficial (assets.tcgdex.net/…/{set}/{número}/).

## Padrões a seguir
| Categoria | Fonte | Padrão |
|---|---|---|
| Carga de dados | `src/components/CollectionValue.jsx:12-41` | `loadItems(userId)` com `.eq('user_id')`, throw em erro, efeito com `cancelled` |
| Regiões | `src/components/FilterPanel.jsx:1`, `src/data/pokemon.json` | `{ id, name, region }` |
| Rótulos de raridade/idioma | `src/components/CardForm.jsx` (LANGUAGES, RARITIES) | reaproveitar os rótulos pt-BR |
| Estilo | `card-por-do-sol`, `superficie-vidro`, `dark:` em tudo | |
| Testes | — | sem testes no projeto; `npx vite build` + navegador |

## Arquivos
| Arquivo | Ação | Por quê |
|---|---|---|
| `src/hooks/useCollection.js` | CREATE | carrega cards + espaços de fichários uma vez (movido do CollectionValue) |
| `src/lib/sets.js` | CREATE | tamanho dos sets na TCGdex (cache) + progresso por coleção |
| `src/lib/stats.js` | CREATE | funções puras: pokedexProgress, byRarity, byLanguage, cardsPerMonth |
| `src/lib/achievements.js` | CREATE | lista de conquistas `{ id, icon, title, goal, progress(stats) }` |
| `src/components/CollectionStats.jsx` | CREATE | % geral + por região, raridade, idioma, gráfico mensal |
| `src/components/Achievements.jsx` | CREATE | grade de medalhas (desbloqueada/bloqueada + barra de progresso) |
| `src/components/CollectionValue.jsx` | UPDATE | usar `lib/collection.js` |
| `src/pages/ProfilePage.jsx` | UPDATE | incluir as duas seções (página fica mais larga no PC) |
| `CLAUDE.md`, `docs/CODEMAPS/*` | UPDATE | documentar |

## Progresso
- [x] **S1** (FEITO) `hooks/useCollection.js` + CollectionValue usando ele (sem mudar comportamento)
- [x] **S2** (FEITO) `lib/stats.js` (funções puras) — validar com dados reais no navegador
- [x] **S3** (FEITO) `lib/achievements.js`
- [x] **S4** (FEITO) `CollectionStats.jsx` (barras CSS, acessível: números em texto, não só cor)
- [x] **S5** (FEITO) `Achievements.jsx`
- [x] **S6** (FEITO) ProfilePage: seções + layout PC/celular
- [x] **S7** (FEITO: navegador ok — 99,9% (falta Charizard: observação "199/165" sem nome), 12 de 63 medalhas, 46 coleções; react-reviewer rodado e achados corrigidos)
- [x] **S8** (FEITO: docs) docs; avisar o usuário (não commitar sem pedido)

## Riscos
| Risco | Probabilidade | Mitigação |
|---|---|---|
| Perfil carrega tudo de novo (valor + estatísticas) | Média | uma única carga compartilhada entre CollectionValue e as seções novas |
| Muitos fichários/folhas deixam o perfil lento | Baixa | consulta única por tabela; cálculo é O(n) |
| Gráfico vazio para quem cadastrou tudo no mesmo dia | Alta (dados atuais) | mostrar mesmo assim, com texto explicando |
| Cartas antigas sem raridade/idioma | Média | grupo "Não informado" |
