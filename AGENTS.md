# Pokédex TCG

**Antes de começar: leia task.md inteiro**

O pacote de continuidade contém apenas `AGENTS.md`, `task.md`, `docs/` e `assets/`. Execute os comandos de desenvolvimento no repositório completo, na pasta com `package.json`. Preserve os modelos e as imagens originais.

Confira a branch e as alterações locais com `git status -sb`. Ao terminar, atualize “Agora” e “Passagens” em [task.md](task.md) com o que mudou, validações e próximo passo. Consulte o [guia do projeto](docs/README.md) e o [inventário de modelos e imagens](assets/README.md).

Gerenciador de coleção de cartas Pokémon TCG: Pokédex dos 1025 Pokémon com a carta de cada um,
e fichários personalizados com folhas de colunas × linhas. Interface e textos em pt-BR.

## Comandos
- `npm run dev` servidor local (Vite, porta 5173)
- `npm run build` confere os tipos (`npm run typecheck`) e gera o pacote de produção. Não há script de lint.
- `npm test` testes das regras (Node 24 roda os `.test.ts` direto); `npm run test:py` testes dos scripts Python
- `npm run preview` serve o build

## Stack
React 19 + Vite 6 + Tailwind 4, React Router 7, Supabase (Auth, Postgres com RLS, Storage),
TCGdex API para busca de cartas, tesseract.js para OCR da câmera. Deploy na Vercel.
TypeScript estrito no site e nos testes (`.ts`/`.tsx`, sem `.js` em `src`; tipos do banco em `src/types/database.ts`).
Scripts de manutenção em Python 3 (`scripts/`, só biblioteca padrão, exceto o extrator do PDF: `scripts/requirements.txt`).

## Mapa do código
Leia `docs/CODEMAPS/` antes de mexer em algo grande:
- architecture.md visão geral e fluxo de dados
- frontend.md rotas, páginas, componentes e estado
- data.md tabelas, formato de `folhas.slots` e buckets do Storage
- dependencies.md serviços externos e scripts

## Convenções
- Commits em pt-BR no formato `feat:` / `fix:` (ex.: `feat: pedir confirmação antes de alterar visibilidade do fichário`)
- Mudanças de funcionalidade passam pelo OpenSpec (`openspec/changes/`)
- Estilo com classes Tailwind inline + utilitários próprios de src/index.css; todo elemento tem variante `dark:`
- Telas têm layout PC e celular, escolhido por `?mode=pc|mobile`
- Há gravações otimistas no Supabase. Confira erros de persistência e recarregue a página ao testar.

## Regras de negócio que não aparecem óbvias no código
- Fichários com nome iniciado em `__` são internos (ex.: `__pokedex_extra__`, as folhas extras da Pokédex)
- Colunas × linhas de um fichário são definidas na criação e não mudam; toda folha nova segue esse formato
- Visual de fichário (capa, 2 folhas, espiral, bolsos) vem de src/components/Binder.tsx; PC mostra 2 páginas, celular 1
- Há uma carta `is_featured` por Pokémon. A galeria pode mostrar outra cópia que satisfaça os filtros.
- Fichário público abre sem login em /ficharios/:id
- Área de Excesso (/excesso) é o fichário interno `__excesso__` (um por usuário, criado na 1ª visita); espaços dele guardam também `quantity` (1–99) e `pokemon_id`
- Decks (/decks, /decks/:id público): tabelas `decks` e `deck_cards` (quantidade 1–99, category Pokemon/Trainer/Energy); capa = `cover_card_id` ou automática (Pokémon mais raro, empate maior HP) em `lib/decks.ts`; regra 60 cartas / 4 cópias só avisa
- Valor das cartas (lib/prices.ts): manual em R$ tem prioridade, senão preço de mercado da TCGdex em R$ (cache `card_prices` 24 h, gravado só pela Edge Function `card-prices` em `supabase/functions/`; o navegador só lê; carta sem `tcgdex_id` usa o id lido da URL da imagem, `tcgdexRefOf`); aparece na Pokédex, fichários, decks e no perfil (total + top 10). Foto enviada passa por OCR (lib/cardOcr.ts) e preenche coleção/raridade/idioma/`tcgdex_id`
- Lista de desejos (/desejos, /desejos/:userId pública): tabelas `wishlist` (única por user_id + tcgdex_id; `obtained_at` = conseguida) e `wishlist_settings` (id = user_id, is_public); "⭐ Quero essa" fica na carta expandida da busca (`lib/wishlist.ts`)
- Perfil público (/u/:userId, sem login): tabela `profile_settings` (id = user_id, is_public, padrão privado; dono só altera is_public). Público libera para visitantes `profiles`, `cards` e a foto em `avatars`; fichários/decks continuam com a própria visibilidade. Botão em Meu Perfil (`lib/profile.ts`)
- Perfil: valor, estatísticas e medalhas usam uma carga só (`hooks/useCollection.ts`). "% da Pokédex" conta a coleção TODA (Pokédex + fichários + Excesso); espaço sem `pokemon_id`/`tcgdex_id` tem o Pokémon lido da observação ("Bulbasaur · 166/165") e a carta lida da URL da imagem da TCGdex. Medalhas são calculadas na hora (`lib/achievements.ts`), sem tabela
- Social (`lib/social.ts`, SQL em docs/sql/add_social.sql): `likes` e `comments` com `target_type` ('fichario'|'deck') + `target_id`; só em alvos públicos; comentário apaga o autor ou o dono do alvo; trigger limpa ao excluir o fichário/deck. Explorar mostra feed de cartas recentes (só de perfis públicos), curtidas e decks públicos
- Trocas (/trocas, `lib/trades.ts`, SQL em docs/sql/add_trades.sql): cruza Excesso público × listas de desejos públicas e busca Pokémon no Excesso público dos outros (qualquer idioma). Tabela `trades` (offer = cartas que o proponente dá, request = que ele pede; cada carta guarda folha_id + slot). Sem UPDATE direto: respond_trade / cancel_trade / confirm_trade / mark_trades_seen. Troca é física; quando os DOIS confirmam, `confirm_trade` diminui as cartas no Excesso de quem deu e marca como conseguida na lista de desejos de quem recebeu. Contador no item 🤝 do menu (15 s)
- Coleção por set (/sets, /sets/:id, sem tabela própria): cartas da TCGdex (pt + en juntas) × coleção TODA do usuário pelo id da TCGdex (`tcgdex_ref`, como no perfil). Duas barras: oficiais (número até o oficial do set, ex.: 165 no 151) e secretas (acima do oficial, ex.: 42); set de promos (oficial = total) não tem secretas (`lib/sets.ts` isSecretCard). "Adicionar as que faltam" grava em lote na lista de desejos (máx. 300, ignora repetidas)
- Atualização automática (`hooks/useAutoRefresh.ts`): as telas com dados releem a cada 15 s (aba escondida não consulta; ao voltar, só relê se passou um ciclo). Passe `paused` enquanto há formulário/espaço aberto ou edição, e `key` com o alvo da tela; o `reload` recebe `{ isStale }` e confere depois do await. Telas com gravação otimista (fichário/Excesso, deck) envolvem cada gravação em `tracked()` para a releitura não desfazer a mudança. `notifyCollectionChanged()` (lib/collectionEvents) faz as outras abas relerem na hora. Galeria e página do Pokémon filtram `cards` por `user_id` (a RLS também libera cartas de perfis públicos)
- Simulador de mão inicial: `OpeningHandDialog` + `lib/openingHand.ts` (sorteio de 7, mulligan automático, chance exata de Básico; estágio pela TCGdex)
- APIs externas: PokéAPI (evoluções e dados na página do Pokémon, `lib/pokeapi.ts`) e CardZ Marketcap (referência PSA 10 de carta graduada PSA, casamento rígido, `lib/cardz.ts`). Sem chaves
- Legalidade do deck: `loadDeckLegality` + `deckFormats` (lib/deckLegality.ts), campo `legal` da TCGdex, reimpressão legal com o mesmo nome (Pokémon: mesmo texto de jogo). Selos em `DeckFormatBadges` (deck e importação)
- Mover carta: `moveCard` (lib/ficharios.ts) + `planMove` (lib/cardMove.ts). Arrastar no PC (MoveDropPanel) ou "Mover para…" (MoveCardDialog). O Excesso soma até 99; do Excesso ×N sai 1 cópia; grava destino → origem com desfazer
- Fichário a partir de modelo: Em branco / Pokédex por região / Set inteiro (`lib/binderTemplates.ts`, `BinderTemplatePicker`). Espaços com `reserved` (sem `image_url`, não contam como carta), carta genérica ou oficial apagada. Esvaziar mantém a reserva; não mescla reservas; o lote preenche a reserva certa
- Duplicar com outro formato: cópia privada de um fichário em outro colunas × linhas (`lib/binderDuplicate.ts` + `lib/binderReformat.ts`). Mesma posição; sem posição → próximo espaço livre. Mescla que não cabe sai da cópia (com aviso). Fotos do slot-images são copiadas
- Escanear em lote: "Modo lote" do scanner (Home, galeria, espaço do fichário) junta uma fila e grava tudo com `lib/batchSave.ts`. Na Pokédex, Treinador e Energia vão para o Excesso. No Excesso, a mesma carta e idioma soma até 99. As que falham ficam na fila
- Importar/exportar: "Importar deck do Pokémon TCG Live" (Meus decks) lê a lista do PTCGL ou do Limitless (`lib/ptcgl.ts`; colar da área de transferência; médias do Limitless são arredondadas e as que dão 0 entram desmarcadas), procura cada carta na TCGdex pela sigla do set + número, conferindo o nome (`lib/deckImport.ts`; sigla → set por `abbreviation.official`, promos `PR-SV` → `SVP`), mostra a revisão e **só cria deck novo** (`createDeckWithCards`, cartas em inglês). "Exportar ▾" no perfil (coleção), fichário/Excesso (só dono) e deck: CSV (`;`, vírgula decimal, fórmulas neutralizadas), PDF pela página `/imprimir/:kind/:id?` (fora do AppShell; "Salvar como PDF" do navegador) e, no deck, a lista do PTCGL. Preço pago só sai das views privadas `my_physical_*` (`lib/inventory.ts`)
- Menu fixo no topo vem de `AppShell` + `TopNav` (só com sessão); páginas usam `h-full`/`min-h-full`, não `h-screen`, e não repetem busca/avatar/tema/sair no próprio cabeçalho

## Cuidados
- `.env` tem as chaves do Supabase e não vai para o git
- Mudanças em RLS e Storage afetam dados de todos os usuários: revisar antes de aplicar

## Continuidade em 18/12/2026

Consulte o [guia de continuidade](docs/README.md) e confira a seção “Agora” de task.md. Abra uma branch por mudança antes de editar. Teste a funcionalidade e o build antes de começar outra branch. A última publicação verificada foi `fb55c87` em 16/12. A entrega documental está em `docs/entrega-claude-2026-12-18`. Confira a base antes de publicar.

- Decks usam `deckCollection.ts`. Só o Excesso começa marcado. Outros fichários são opcionais. Cópias soltas e escolhas pertencem ao usuário em cada deck. Exclua Pokédex e folhas extras desse cálculo.
- Home, perfil e coleções têm contagens próprias. Mantenha os filtros de PC e celular compatíveis e preserve tipos e gerações no JSON local.
- As duas migrações de cartas físicas e origens já estão em produção. Consulte [o mapa de dados](docs/CODEMAPS/data.md). Use colunas públicas explícitas em consultas compartilhadas e views privadas para as compras do dono.
