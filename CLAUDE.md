# Pokédex TCG

**Antes de começar: leia task.md inteiro**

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
- Todo botão que abre mais opções usa `components/FloatingPanel.tsx`. Ele leva o menu para o `<body>`, preso ao botão, e abre por cima de tudo. Um `absolute` dentro de cabeçalho com vidro (`backdrop-blur`) fica preso atrás da barra seguinte.
- Caixas `superficie-vidro` ficam sempre na camada de baixo (`position: relative; z-index: 0`, na camada base de `src/index.css`). Quem precisa ficar por cima usa `z-*` próprio ou portal; as classes `sticky`, `fixed` e `z-*` da própria caixa continuam valendo.
- Há gravações otimistas no Supabase. Confira erros de persistência e recarregue a página ao testar.

## Regras de negócio que não aparecem óbvias no código
- Fichários com nome iniciado em `__` são internos (ex.: `__pokedex_extra__`, as folhas extras da Pokédex)
- Colunas × linhas de um fichário são definidas na criação e não mudam; toda folha nova segue esse formato.
  - "Duplicar com outro formato" (dono, fichário comum) cria uma cópia privada (`lib/binderDuplicate.ts`, regras em `lib/binderReformat.ts`).
  - Cada espaço fica na mesma folha, linha e coluna. Carta sem posição vai para o próximo espaço livre.
  - Mescla que não cabe é desfeita e a carta dela é apagada da cópia, com aviso antes de confirmar.
  - Fotos enviadas são copiadas para a pasta do fichário novo.
- Mover carta: `moveCard` em `lib/ficharios.ts`, regras em `lib/cardMove.ts`.
  - O destino é outro fichário seu ou o Excesso. No PC dá para arrastar para o painel `MoveDropPanel`; no espaço há o botão "Mover para…" (`MoveCardDialog`, com mapa de espaços livres).
  - O Excesso soma na mesma carta e idioma (até 99).
  - Do Excesso ×N sai 1 cópia, e o preço pago fica com a pilha.
  - Grava o destino e depois a origem. Se a origem falhar, relê e desfaz o destino.
  - Foto enviada é copiada para o destino; a antiga sai depois.
- Fichário a partir de modelo (Novo Fichário: Em branco, Pokédex por região, Set inteiro; `lib/binderTemplates.ts`).
  - As folhas nascem com espaços reservados: `slot.reserved` = `{ pokemon_id, name, number }` ou `{ tcgdex_id, name, number, total, image_url }`.
  - O espaço reservado fica com `image_url` null, então não conta como carta.
  - A tela mostra a carta genérica (Pokédex) ou a carta oficial do set, apagadas.
  - Esvaziar o espaço mantém a reserva.
  - Não dá para mesclar espaços reservados, e uma folha só de reservas não conta como vazia.
  - O modo lote põe a carta na reserva dela (mesmo `tcgdex_id` ou mesmo Pokémon) antes do 1º espaço livre.
- Visual de fichário (capa, 2 folhas, espiral, bolsos) vem de src/components/Binder.tsx; PC mostra 2 páginas, celular 1
- Há uma carta `is_featured` por Pokémon. A galeria pode mostrar outra cópia que satisfaça os filtros.
- Fichário público abre sem login em /ficharios/:id
- Área de Excesso (/excesso) é o fichário interno `__excesso__` (um por usuário, criado na 1ª visita); espaços dele guardam também `quantity` (1–99) e `pokemon_id`
- Decks (/decks, /decks/:id público): tabelas `decks` e `deck_cards` (quantidade 1–99, category Pokemon/Trainer/Energy); capa = `cover_card_id` ou automática (Pokémon mais raro, empate maior HP) em `lib/decks.ts`; regra 60 cartas / 4 cópias só avisa.
  - Legalidade em Standard e Expanded: `loadDeckLegality` (lib/decks.ts) busca o campo `legal` da TCGdex, e `deckFormats` (lib/deckLegality.ts) dá o resultado.
  - Energia básica é sempre legal. Carta sem dado fica "não verificada".
  - Impressão ilegal vale por uma reimpressão legal com o mesmo nome; Pokémon precisa também do mesmo HP, habilidades e ataques.
  - Os selos aparecem no deck (com escolha do formato que destaca as cartas) e na revisão do Importar deck.
  - "🎲 Comprar mão" (`OpeningHandDialog`, regras em `lib/openingHand.ts`) sorteia 7 cartas respeitando as quantidades, com mulligan automático.
  - A chance de ter ao menos 1 Básico é exata (hipergeométrica).
  - O estágio de cada Pokémon vem da TCGdex (`stage`). Sem resposta, a carta fica "não verificada" e aparece o botão "Tentar de novo".
- Valor das cartas (lib/prices.ts): manual em R$ tem prioridade, senão preço de mercado da TCGdex em R$ (cache `card_prices` 24 h, gravado só pela Edge Function `card-prices` em `supabase/functions/`; o navegador só lê; carta sem `tcgdex_id` usa o id lido da URL da imagem, `tcgdexRefOf`); aparece na Pokédex, fichários, decks e no perfil (total + top 10). Foto enviada passa por OCR (lib/cardOcr.ts) e preenche coleção/raridade/idioma/`tcgdex_id`
- Lista de desejos (/desejos, /desejos/:userId pública): tabelas `wishlist` (única por user_id + tcgdex_id; `obtained_at` = conseguida) e `wishlist_settings` (id = user_id, is_public); "⭐ Quero essa" fica na carta expandida da busca (`lib/wishlist.ts`)
- Perfil público (/u/:userId, sem login): tabela `profile_settings` (id = user_id, is_public, padrão privado; dono só altera is_public). Público libera para visitantes `profiles`, `cards` e a foto em `avatars`; fichários/decks continuam com a própria visibilidade. Botão em Meu Perfil (`lib/profile.ts`)
- Perfil: valor, estatísticas e medalhas usam uma carga só (`hooks/useCollection.ts`). "% da Pokédex" conta a coleção TODA (Pokédex + fichários + Excesso); espaço sem `pokemon_id`/`tcgdex_id` tem o Pokémon lido da observação ("Bulbasaur · 166/165") e a carta lida da URL da imagem da TCGdex. Medalhas são calculadas na hora (`lib/achievements.ts`), sem tabela
- Social (`lib/social.ts`, SQL em docs/sql/add_social.sql): `likes` e `comments` com `target_type` ('fichario'|'deck') + `target_id`; só em alvos públicos; comentário apaga o autor ou o dono do alvo; trigger limpa ao excluir o fichário/deck. Explorar mostra só o que o usuário marcou como público: perfis públicos (`PublicPeople`), fichários públicos (inclusive Pokédex e Excesso; perfil do dono por left join, `!inner` só ao filtrar pelo nome) e até 50 decks públicos. O feed de cartas recentes (`RecentFeed`) saiu do Explorar
- Trocas (/trocas, `lib/trades.ts`, SQL em docs/sql/add_trades.sql): cruza Excesso público × listas de desejos públicas e busca Pokémon no Excesso público dos outros (qualquer idioma). Tabela `trades` (offer = cartas que o proponente dá, request = que ele pede; cada carta guarda folha_id + slot). Sem UPDATE direto: respond_trade / cancel_trade / confirm_trade / mark_trades_seen. Troca é física; quando os DOIS confirmam, `confirm_trade` diminui as cartas no Excesso de quem deu e marca como conseguida na lista de desejos de quem recebeu. Contador no item 🤝 do menu (15 s)
- Coleção por set (/sets, /sets/:id, sem tabela própria): cartas da TCGdex (pt + en juntas) × coleção TODA do usuário pelo id da TCGdex (`tcgdex_ref`, como no perfil). Duas barras: oficiais (número até o oficial do set, ex.: 165 no 151) e secretas (acima do oficial, ex.: 42); set de promos (oficial = total) não tem secretas (`lib/sets.ts` isSecretCard). "Adicionar as que faltam" grava em lote na lista de desejos (máx. 300, ignora repetidas)
- Atualização automática (`hooks/useAutoRefresh.ts`): as telas com dados releem a cada 15 s (aba escondida não consulta; ao voltar, só relê se passou um ciclo). Passe `paused` enquanto há formulário/espaço aberto ou edição, e `key` com o alvo da tela; o `reload` recebe `{ isStale }` e confere depois do await. Telas com gravação otimista (fichário/Excesso, deck) envolvem cada gravação em `tracked()` para a releitura não desfazer a mudança. `notifyCollectionChanged()` (lib/collectionEvents) faz as outras abas relerem na hora. Galeria e página do Pokémon filtram `cards` por `user_id` (a RLS também libera cartas de perfis públicos)
- Importar/exportar: "Importar deck do Pokémon TCG Live" (Meus decks) lê a lista do PTCGL ou do Limitless (`lib/ptcgl.ts`; colar da área de transferência; médias do Limitless são arredondadas e as que dão 0 entram desmarcadas), procura cada carta na TCGdex pela sigla do set + número, conferindo o nome (`lib/deckImport.ts`; sigla → set por `abbreviation.official`, promos `PR-SV` → `SVP`), mostra a revisão e **só cria deck novo** (`createDeckWithCards`, cartas em inglês). "Exportar ▾" no perfil (coleção), fichário/Excesso (só dono) e deck: CSV (`;`, vírgula decimal, fórmulas neutralizadas), PDF pela página `/imprimir/:kind/:id?` (fora do AppShell; "Salvar como PDF" do navegador) e, no deck, a lista do PTCGL. Preço pago só sai das views privadas `my_physical_*` (`lib/inventory.ts`)
- Escanear em lote (scanner da Home, da galeria e do espaço do fichário): a fila é salva de uma vez (`lib/batchSave.ts`).
  - Pokédex: um registro por cópia; destaque só se o Pokémon ainda não tiver. Treinador e Energia vão para o Excesso.
  - Fichário: cada cópia ocupa o primeiro espaço vazio; sem espaço, cria folhas novas.
  - Excesso: soma no espaço da mesma carta e idioma, até 99.
  - As cartas que falham ficam na fila. No fichário, salvar em lote fecha o espaço aberto e relê as folhas.
- APIs externas grátis, sem chave e com CORS:
  - **PokéAPI** (`lib/pokeapi.ts`, `PokemonEvolution`): a página do Pokémon mostra altura, peso, lendário/mítico e a cadeia de evolução clicável. Se a PokéAPI falhar, o bloco some.
  - **CardZ Marketcap** (`lib/cardz.ts`): numa carta graduada PSA, "Carta física" mostra o preço de referência PSA 10, a população e o preço sem graduação, em US$, com a citação da fonte. Esse valor não entra no total da coleção.
  - A carta da CardZ só é usada quando idioma, número, total, set e nome exato batem. Na dúvida, nada aparece. Idioma "Outro" não busca.
  - Avaliação das outras APIs do public-apis em task.md (19/12/2026).
- Menu fixo no topo vem de `AppShell` + `TopNav` (só com sessão); páginas usam `h-full`/`min-h-full`, não `h-screen`, e não repetem busca/avatar/tema/sair no próprio cabeçalho

## Cuidados
- `.env` tem as chaves do Supabase e não vai para o git
- Mudanças em RLS e Storage afetam dados de todos os usuários: revisar antes de aplicar

## Continuidade em 16/12/2026

Leia [a entrega ao Claude](LEIA-ME-CLAUDE.md). Abra uma branch por mudança antes de editar. Teste a funcionalidade e o build antes de começar outra branch. A produção usa `fb55c87`, à frente da referência local de `origin/main`. Confira a base antes de publicar.

- Decks usam `deckCollection.ts`. Só o Excesso começa marcado. Outros fichários são opcionais. Cópias soltas e escolhas pertencem ao usuário em cada deck. Exclua Pokédex e folhas extras desse cálculo.
- Home, perfil e coleções têm contagens próprias. Mantenha os filtros de PC e celular compatíveis e preserve tipos e gerações no JSON local.
- As duas migrações de cartas físicas e origens já estão em produção. Consulte [o mapa de dados](docs/CODEMAPS/data.md). Use colunas públicas explícitas em consultas compartilhadas e views privadas para as compras do dono.
