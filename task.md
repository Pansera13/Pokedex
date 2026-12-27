# Pokédex TCG — estado do projeto

## Agora

**27/12/2026 · Migração TypeScript + Python, parte 6 de 6 (última)** — Branch `refactor/typescript-python`, sobre a parte 5 (`443e5b0`). Nada na `main`, sem deploy.
- **Scripts em Python 3:** os 5 `.js` de `scripts/` viraram `fetch_pokemon.py`, `populate_demo.py`, `upload_placeholders.py`, `upload_placeholders_v2.py` e `replace_placeholders.py`; `extract-placeholders.py` → `extract_placeholders.py`.
  - `supabase_rest.py`: Auth, insert e Storage do Supabase só com a biblioteca padrão (sem `pip install`); lê o `.env`.
  - `requirements.txt` só para o extrator do PDF (pymupdf, pillow). `dotenv` saiu do `package.json`.
  - O repositório não tem mais nenhum `.js`/`.jsx` versionado.
- **Mudanças de comportamento:**
  - `fetch_pokemon.py` mantém `generation` e `types` (o JS apagava) e tem `--out`;
  - `populate_demo.py` não tem mais chave nem senha no código: senha por argumento ou `DEMO_PASSWORD`;
  - erros de rede viram mensagem (não traceback); 429/5xx tentam de novo; `pokemon.json` é gravado de forma atômica; listagem do bucket com ordem fixa para paginar.
- **Docs:** CLAUDE.md, AGENTS.md, README e CODEMAPS: stack TypeScript + Python, 140 caminhos `.js` → `.ts`/`.tsx`, comandos `npm test` e `npm run test:py`.
- **Verificação:**
  - typecheck limpo, 108 testes TS, 37 testes Python (`npm run test:py`, sem rede) e build passando;
  - real: `fetch_pokemon.py --out` contra a PokéAPI gerou arquivo idêntico ao `pokemon.json` atual, também tirando os tipos de 3 Pokémon (rebuscados certo);
  - real, só leitura: busca na TCGdex (melhor carta), imagem `v2/25.png` do bucket responde 200, login falso dá "Invalid login credentials". Nada foi gravado no Supabase;
  - revisão ECC (python-reviewer): sem CRITICAL; os HIGH/MEDIUM foram corrigidos.
- **Próximo:** teste logado no navegador pelo usuário; depois decidir se a branch vai para a `main`.
- **Aviso:** a senha antiga da conta demo continua no histórico do git; se `demo@pokedex.com` existe em produção, troque a senha.

**27/12/2026 · Migração TypeScript + Python, parte 5 de ~6** — Branch `refactor/typescript-python`, sobre a parte 4 (`866ea7b`). Commit `443e5b0`.
- **Convertidos:** as 19 páginas, `App` e `main` viraram `.tsx`. `src` agora é 100% TypeScript, e `allowJs` foi desligado: um `.js`/`.jsx` novo em `src` não é mais aceito.
- **Scripts:** `npm test` só roda `.test.ts`; `index.html` aponta para `main.tsx`.
- **Volume:** 943 apontamentos resolvidos, tipando só o que o `tsc` apontou.
- **Novidades:**
  - `useSession()` (AuthContext), para as telas dentro do AuthGuard, onde a sessão sempre existe;
  - `StoredTradeCard` (offer/request das trocas);
  - `UserSettings` com `pc`/`mobile`;
  - `CardFormData` = colunas de `cards`.
- **Correções:**
  - `main` importava `App.jsx`/`AuthContext.jsx` com extensão; o Vite resolvia `.jsx` → `.tsx` sozinho, e agora o import é sem extensão;
  - `PersonRow` das Trocas: mantido o `want` opcional, porque um padrão `[]` mostraria "Quer… Nada" na busca.
- **Verificação:**
  - typecheck limpo, 108 testes passando e build passando;
  - no navegador, sem login: login, `/` → `/login`, deck (legalidade e valor R$ 73,47), Pokédex (PC), Excesso (celular, R$ 49,70), lista de desejos e perfil ("Medalhas 17 de 135"), sem erros no console.
- **Próximo:**
  - parte 6: scripts em Python;
  - atualizar CLAUDE.md, AGENTS.md e docs/CODEMAPS ("JavaScript puro" → TypeScript);
  - revisão final e teste logado.

**27/12/2026 · Migração TypeScript + Python, parte 4 de ~6** — Branch `refactor/typescript-python`, sobre a parte 3 (`c15cc44`).
- **Convertidos:** os 40 componentes viraram `.tsx`. `src/components` agora é 100% TypeScript.
- **Como foi feito:** renomear e tipar só o que o `tsc` apontou (props, estados, refs e eventos), sem reescrever. Foram 712 apontamentos, todos resolvidos.
- **Tipos novos:** `QueueItem` (ScanQueue), `PokedexCardRow` (CardList), `DeckboxCard`, `PhysicalCardState`, `BinderTemplate` e `ReviewItem` (DeckImportDialog).
- **Libs ganharam campos que já existiam nos dados:** `ApiCard.stage`/`set.cardCount` (tcgdex), `SourceItem.where/pageNumber/slotNumber` e `TradeCard.match` com `'search'`.
- **Ajustes de comportamento** (só em casos que antes quebravam ou davam valor sem sentido):
  - `cardThumb` sem imagem devolve `undefined` em vez de `null`/`''`; o `<img>` fica sem src do mesmo jeito.
  - `ExportMenu` sem usuário dá erro claro.
  - `prepareFrame` sem canvas 2D não quebra; o OCR cai no campo manual.
- **Verificação:**
  - typecheck limpo, 108 testes passando e build passando;
  - no navegador, sem login:
    - deck público: legalidade, "Comprar mão" (77,8%, "Mão 2" ao comprar de novo, Esc fecha) e comentários;
    - Pokédex pública: filtros "pika" → 1 espaço e "Com carta" → 464;
    - perfil público: "Medalhas (17 de 135)" e "Pokédex completa".
  - Lição: o servidor do Vite aberto antes da renomeação guardou os caminhos `.jsx` e mostrou tela em branco. Reiniciar resolveu, e o build já estava ok.
- **Próximo:**
  - parte 5: as 19 páginas, `App` e `main` (`.jsx` → `.tsx`), depois desligar `allowJs`;
  - parte 6: os scripts em Python.

**27/12/2026 · Migração TypeScript + Python, parte 3 de ~6** — Branch `refactor/typescript-python`, sobre a parte 2 (`7ab2e78`).
- **Convertidos:** os 10 hooks viraram `.ts` e os 2 contexts viraram `.tsx`. `src/hooks` e `src/contexts` agora são 100% TypeScript.
- **Tipos novos:** `CollectionEntry`/`CollectionState` (useCollection), `CollectionValueState`, `MoveDestination`, `AuthValue`/`Profile`, `CardSearchTarget` e `VisibilityTable` (ficharios, decks, profile_settings, wishlist_settings).
- **Ajuste:** `usePokedexCards` sem usuário agora sai de "carregando" na hora. Antes fazia uma consulta inútil com `user_id` indefinido.
- **Verificação:**
  - typecheck limpo, 108 testes passando e build passando;
  - no navegador, sem login:
    - perfil público: "Medalhas (17 de 135)" e valor R$ 541.361,49, idêntico à produção carregada logo depois;
    - login sem erro no console.
  - Uma 1ª leitura deu um valor diferente porque os preços do dia ainda estavam sendo atualizados no servidor (150 por visita). Com a mesma cotação, os dois convergiram.
- **Próximo:** parte 4, os 40 componentes (`.jsx` → `.tsx`).

**26/12/2026 · Migração TypeScript + Python, parte 2 de ~6** — Branch `refactor/typescript-python`, sobre a parte 1 (`e9e52cd`).
- **Convertidas:** as outras 24 libs de `src/lib` viraram `.ts`. Agora `src/lib` é 100% TypeScript.
  - Onda 2a, APIs externas: tcgdex, cardz, ptcgl, deckImport, cardOcr, sets, pokeapi, stats, achievements, images, cardLabels, collectionEvents.
  - Onda 2b, banco: supabase, ficharios, binderPages, profile, wishlist, social, prices, batchSave, binderDuplicate, trades, decks, inventory.
- **Tipos do banco:** `src/types/database.ts`, condensado do `generate_typescript_types`. O cliente virou `createClient<Database>`, então cada `.select('…')` confere as colunas.
- **Ao mudar o schema:** atualizar `database.ts` junto com `docs/sql`.
- **Ajustes:**
  - `ficharios.readPagesOf` é usado pelas folhas do dono e pela visualização compartilhada, que antes repetiam o mesmo código;
  - `slotsOf`/`asJson`/`toRow` fazem a ponte entre o JSON de `folhas` e o tipo `Slot`;
  - `moveCard` devolve erro se a folha de destino sumiu (antes quebrava);
  - duplicar sem folhas devolve erro (não cria cópia vazia).
- **Testes:** `ptcgl` e `externalApis` viraram `.ts`.
- **Verificação:**
  - typecheck limpo, 108 testes passando e build passando;
  - no navegador, sem login:
    - perfil público com 1025 cartas: R$ 531.435,75 e "Medalhas (17 de 135)", igual à produção;
    - Excesso público: valor R$ 49,70;
    - Pokédex: "Com carta" mostra 464, igual ao banco;
    - lista de desejos pública.
  - Os 36 erros 404 no console do perfil também aparecem na produção: são a TCGdex dizendo que o set não existe em pt antes de buscar em en.
  - Revisão ECC (typescript-reviewer): nada CRITICAL, HIGH ou MEDIUM. O único LOW relevante (duplicar sem folhas) foi corrigido.
- **Próximo:** parte 3, hooks e contexts (`src/hooks`, `src/contexts`).

**26/12/2026 · Migração TypeScript + Python, parte 1 de ~6** — Branch `refactor/typescript-python` (base `main` `f4a7092`).
- **Base:**
  - `typescript` e `@types/node` instalados;
  - `tsconfig.json` com strict, aceitando `.js`/`.jsx` até a conversão acabar;
  - `tests/tsconfig.json` mais leve para os dados de exemplo;
  - `vite.config.ts` e `src/vite-env.d.ts`.
- **Scripts:** `npm run typecheck`; `npm run build` passa a checar os tipos antes; `npm test` roda `.ts` e `.js`.
- **Convertidas para `.ts`:**
  - 14 libs sem banco: tcgdexId, pokemonNames, physicalCard, openingHand, deckLegality, exportCsv, publicLink, deckCollection, galleryFilters, batchPlacement, binderReformat, cardMove, binderTemplates, slotFilters;
  - os 12 testes delas, que rodam direto no Node 24.
- **Tipos novos:** `src/types/binder.ts` com `Slot`, `Page`, `Reservation` e `ScannedCard`. Só `occupied` é garantido no JSON do banco. O `emptySlot` repetido em 4 arquivos ficou só em `batchPlacement`.
- **Verificação:**
  - typecheck sem erros, 108 testes passando e build passando;
  - no navegador, sem login: filtro da Pokédex pública ("pika" encontra 1 espaço) e deck público (legalidade e "Comprar mão", 77,8%), sem erros no console.
- **Próximo:**
  - Parte 2: libs com Supabase (supabase, ficharios, binderPages, decks, prices, tcgdex…), com os tipos gerados do banco.
  - Depois: hooks/contexts, componentes, páginas e os scripts em Python.
  - O CLAUDE.md ainda diz "JavaScript puro"; atualizar no fim.

**20/12/2026 · Filtros no link público** — Branch `feat/filtros-publicos`.
- **O que faz:** os filtros (nome, número, região, coleção, com/sem carta) passam a valer em todo fichário público, inclusive a Pokédex, e não só no Excesso.
- **Correção na Pokédex:** os espaços agora levam `pokemon_id` e `placeholder`. Assim, "com carta" não conta os Pokémon que faltam, e a busca por nome encontra o Pokémon.
- **Organização:** a lógica saiu para `src/lib/slotFilters.js`, testada em `tests/slotFilters.test.js`.
- **Verificação:** 108 testes passam. Sem login, na Pokédex pública, "pika" encontra 1 espaço e "Com carta" mostra 464, igual ao banco.

**20/12/2026 · Publicado** — A `main` foi de `c07496a` para `c896f6b` por fast-forward, sem merge. A Vercel publicou em produção (`dpl_4hmmJaJ21KDB29t2ZJwM1ukmdxR7`, READY).
- **O que entrou:**
  - modo lote do scanner;
  - duplicar com outro formato;
  - fichário a partir de modelo;
  - mover carta;
  - legalidade do deck;
  - PokéAPI e CardZ;
  - simulador de mão;
  - Explorar só com o que é público.
- **SQL:** só o `backfill_profiles.sql`, já aplicado antes.
- **Verificação:** o pacote publicado tem os textos das funções novas e não tem mais o feed. Build e 104 testes passaram no commit publicado.
- **Ainda não foi testado logado em produção.**

**20/12/2026 · Explorar mostra tudo que é público** — Branch `fix/explorar-publicos`, criada a partir de `feat/simulador-mao` (`39a86b1`, já no GitHub). Sem commit.
- **Causa:** o fichário público do amigo era a Pokédex dele, e o Explorar excluía a Pokédex de propósito. O `profiles!inner` também escondia o fichário quando o perfil do dono não podia ser lido.
- **Correção no código:**
  - a Pokédex pública entra no Explorar;
  - o perfil do dono vem por left join;
  - o Explorar mostra só o que o usuário marcou como público: perfis, fichários (inclusive Pokédex) e decks. O feed de cartas recentes e as listas de desejos saíram, a pedido do usuário;
  - os decks passam de 12 para 50.
- **Banco de produção:** perfil criado para as 2 contas que não tinham (`docs/sql/backfill_profiles.sql`, aprovado pelo usuário).
- **Teste:** a consulta nova, rodada como visitante, mostra os 3 fichários públicos; a antiga não mostrava nenhum. Build e 104 testes passam.
- **Falta:** deploy, para chegar ao site.

**19/12/2026 · Simulador de mão inicial (PKX-18)** — Branch `feat/simulador-mao`, criada a partir de `feat/apis-externas` (`d1cd1a2`, já no GitHub). Sem commit e sem SQL.
- **O que faz:** o botão "🎲 Comprar mão" no deck mostra 7 cartas com os Básicos destacados, mulligan automático com contagem, a chance exata de ter ao menos 1 Básico e "Comprar de novo".
- **Revisão de React:** os achados foram corrigidos (foco preso na janela, erro com "tentar de novo", limite de mulligan, aviso falado a cada mão, retrato do deck ao abrir). Os 104 testes e o build passam. A TCGdex foi testada no navegador.
- **Ainda não foi testado logado.**

**19/12/2026 · APIs externas** — Branch `feat/apis-externas`, criada a partir de `feat/deck-formato` (`e38eb17`, já no GitHub). Sem commit, sem SQL e sem chaves. Avaliei as 15 APIs de Pokémon do public-apis.
- **Integradas:**
  - **PokéAPI:** evoluções, altura e peso na página do Pokémon.
  - **CardZ:** referência PSA 10 nas cartas graduadas PSA.
- **Descartadas:**
  - **pokemontcg.io:** instável, com legalidade e preços desatualizados.
  - **Repetem o que o app já tem:** os GraphQL e o PokéSprite.
  - **Plano grátis curto demais ou pago:** Master Setter (português só no pago), PokéWallet, Valo.Data e TickerMint.
  - **Worth the Rip:** só produtos lacrados, que o app não registra.
  - **NeoSatoshi:** fica para depois. Precisa de conta e chave do usuário; são 50 cartas por mês grátis.
- **Revisão de React:** os achados foram corrigidos (idioma "Outro", total ausente, set e nome exato, prefixo do número, limite de tempo, datas, acessibilidade). Os 98 testes e o build passam. As duas APIs foram testadas no navegador.
- **Ainda não foi testado logado.**

**19/12/2026 · Deck legal em Standard/Expanded** — Branch `feat/deck-formato`, criada a partir de `feat/mover-carta` (`aecda6b`, já no GitHub). Sem commit e sem SQL.
- **O que faz:** selos Standard e Expanded no deck e na importação. As cartas que não valem no formato escolhido ganham destaque vermelho. A reimpressão legal vale (Pokémon só com o mesmo texto de jogo).
- **Revisão de React:** os achados foram corrigidos (limite de candidatas, comparação de texto, falha por formato, `legal` ausente, id lido da imagem, acessibilidade). Os 86 testes e o build passam. A busca na TCGdex foi testada no navegador.
- **Ainda não foi testado logado.**

**18/12/2026 · Mover carta** — Branch `feat/mover-carta`, criada a partir de `feat/fichario-modelo` (`55d8661`, já no GitHub). Sem commit e sem SQL.
- **Como move:** arrastar no PC ou "Mover para…" no espaço, com escolha do espaço livre num mapa. O Excesso soma até 99. Do Excesso ×N sai 1 cópia.
- **Revisão de React:** os achados foram corrigidos (preço duplicado, foto órfã, trava de "espaço mudou", releitura antes de desfazer e arrastar no Firefox). Os 78 testes e o build passam.
- **Ainda não foi testado logado no navegador.**
- **Pendente:** a gravação não é atômica. Uma RPC no Postgres resolveria, mas exige SQL.

**18/12/2026 · Fichário a partir de modelo** — Branch `feat/fichario-modelo`, criada a partir de `feat/duplicar-formato` (`ae9108c`, já no GitHub). Sem commit e sem SQL, porque `reserved` fica dentro do JSON `folhas.slots`. Novo Fichário oferece três modelos: Em branco, Pokédex por região (ou Todas) e Set inteiro. Os espaços reservados aparecem com a carta genérica ou oficial apagada, e o espaço tem os botões "Usar esta carta" e "Buscar cartas". Os achados da revisão de React foram corrigidos, e os 68 testes e o build passam. **Ainda não foi testado logado no navegador.**

**18/12/2026 · Duplicar com outro formato** — Branch `feat/duplicar-formato`, criada a partir de `feat/escanear-lote` (`ec84169`, já no GitHub). Sem commit e sem SQL. Botão no fichário e janela `DuplicateFormatDialog`, com estas regras:
- cada espaço fica na mesma posição;
- carta sem posição vai para o próximo espaço livre;
- mescla que não cabe é desfeita e a carta é apagada da cópia, com aviso;
- fotos copiadas no Storage.

Os achados da revisão de React foram corrigidos, e os 62 testes e o build passam. **Ainda não foi testado logado no navegador.** Se a aba fechar no meio da cópia, sobra um fichário privado vazio.

**18/12/2026 · Escanear em lote** — Branch `feat/escanear-lote`, sem SQL. O "Modo lote" do scanner (`CameraScanner` + `ScanQueue`) tem fila com corrigir, remover e quantidade. O destino é Pokédex, Excesso ou um fichário, e "Salvar todas" grava tudo de uma vez:
- regras em `lib/batchPlacement.js`, com testes;
- gravação em `lib/batchSave.js`.

Os achados da revisão de React foram corrigidos e os 53 testes e o build passam. **Ainda não foi testado logado no navegador**, porque falta o login do usuário. Também falta controle de versão das folhas, para gravações simultâneas na mesma folha.

**18/12/2026 · Publicado** — A `main` foi do `d1980a3` ao `c07496a` sem merge, e a Vercel publicou em produção (`dpl_2tWQY3JgwYHzFqQAkfLgM9Vwnrk8`, READY). Entraram a Home nova, a importação e exportação, e as entregas do Codex que já estavam na Vercel desde `fb55c87`, agora também na `main`. Não houve SQL novo. O site respondeu na tela de login, e o pacote publicado tem a Home nova, a importação e a página de impressão.

**18/12/2026 · Colagem em Buscar carta** — A branch `feat/colar-imagem-carta` adiciona leitura de uma imagem por vez no campo da busca. A implementação é local, sem publicação. A importação e a exportação continuam com mudanças locais separadas, ainda sem commit.

**18/12/2026 · Importar e exportar (em andamento)** — Branch `feat/importar-exportar`, criada a partir de `docs/entrega-claude-2026-12-18` (código de `fb55c87`). Sem commit, sem push e sem SQL. Importação de deck do Pokémon TCG Live com revisão, exportação em CSV, PDF (página `/imprimir/...`) e lista do PTCGL. Os 38 testes Node e o build passam, e a busca na TCGdex foi conferida com uma lista real. Os achados dos revisores de React e de segurança foram corrigidos. Telas testadas logado em 18/12 (ver Passagens). Pronto para commit, quando o usuário pedir.

**18/12/2026 · Retomada pelo Claude** — A branch `docs/entrega-claude-2026-12-18` parte de `a67f436`. O código do aplicativo permanece igual ao de `fb55c87`. O [guia de continuidade](docs/README.md) reúne os mapas, os testes e os scripts SQL. O [inventário de assets](assets/README.md) acompanha os dois modelos GLB e a referência em PNG.

**Onde paramos** — A última funcionalidade publicada permite ajustar as cópias de uma carta por deck. A conferência ignora a Pokédex, inclusive as folhas extras. A indicação de falta pode ser correta mesmo quando o usuário tem a carta na Pokédex. A quantidade manual registra cópias disponíveis para aquele deck sem mover cartas. A lista de 60 cartas e a disponibilidade física são dados diferentes.

**Última publicação conferida em 16/12** — [Pokédex TCG](https://pokedex20-two.vercel.app/) recebeu `fb55c87` de `feat/origens-cartas-deck` na Vercel (`dpl_DbnBgdeQBZaLCtnUGTxKBnEcZEkH`). As migrações [physical_cards.sql](docs/sql/physical_cards.sql) e [deck_card_sources.sql](docs/sql/deck_card_sources.sql) foram aplicadas no Supabase de produção. Não reaplique esses scripts. Confira a base antes de publicar, pois a main local estava atrás dessa entrega.

**Próximo passo** — Em ambiente de teste, validar com duas contas e dois dispositivos a persistência de “Ajustar cópias” e o isolamento dos dados de compra. Siga o [roteiro](docs/README.md#validacao). Abra uma branch por alteração e conclua os testes antes de iniciar a próxima.

**Excesso** — o último lote conferido em 15/12 tinha 219 cartas em 108 espaços. É um registro histórico. Confira o saldo atual antes de novos lotes e some cópias da mesma edição no espaço existente.

## O que o jogo tem

A Pokédex TCG é um gerenciador de coleção de cartas. A interface em português tem versões para PC e celular.

| Área | O que está implementado |
| --- | --- |
| Início | Resumo, seis cartas datadas mais recentes, atalhos e modo automático ou manual |
| Galerias | Filtros por nome, tipo, geração, raridade e idioma combinados aos anteriores |
| Cartas físicas | Estado, gradeação, preço pago, data e resultado estimado por cópia |
| Montagem de decks | Quantidade solta, seleção de origens, total em falta e envio para desejos |
| Pokédex | 1.025 Pokémon, carta em destaque por espécie, busca na TCGdex, câmera e leitura por OCR |
| Organização | Fichários personalizados, folhas extras, Excesso com quantidades e decks com avisos de composição |
| Progresso | Preços em reais, estatísticas, medalhas, lista de desejos e acompanhamento de cartas oficiais e secretas por coleção |
| Comunidade | Perfis públicos, Explorar, curtidas, comentários e trocas com confirmação das duas partes |
| Sincronização | Consultas periódicas nas telas participantes, pausa durante edição e avisos entre abas |
| Importar e exportar | Deck novo a partir da lista do Pokémon TCG Live (com revisão), CSV e PDF de inventário da coleção, fichário ou deck, e lista do PTCGL do deck (branch `feat/importar-exportar`, ainda não publicada) |

O [inventário](assets/README.md) registra os arquivos 3D disponíveis para referência. A cópia dos modelos não altera o visual do aplicativo.

## O que falta validar

- [x] Conferir a publicação de fb55c87 e a presença de “Ajustar cópias” no site.
- [ ] Confirmar que as cópias soltas e origens persistem por usuário e deck e que compras ficam visíveis apenas para o dono.
- [ ] Testar PC e celular com a mesma conta e depois com outra conta pública. Conferir se cada galeria mostra apenas as próprias cartas.
- [ ] Repetir o teste de edição em fichários e decks, incluindo uma gravação enquanto outra aba está aberta.
- [ ] Conferir se os modelos recuperados são as versões finais e se as cartas atravessam a tampa durante o fechamento.
- [x] Importar e exportar (`feat/importar-exportar`): importação, revisão, lista do PTCGL de ida e volta, CSV e PDF testados logado.
- [ ] Abrir o CSV no Excel de verdade e salvar um PDF pela janela de impressão (no teste, os dois foram conferidos pela página e pelo conteúdo gerado).
- [ ] Conferir a exportação de um deck público de outra pessoa (não havia nenhum no banco).

**Limites conhecidos da atualização automática** — o último teste registrado deixou de fora as folhas extras da Pokédex, as sugestões de trocas, o Explorar e o nome do fichário aberto. As propostas de troca já são atualizadas. Confirmar o escopo antes de ampliar a funcionalidade.

## Passagens

### 18/12/2026 — Home mais bonita (Claude)

Branch `feat/home-painel`, criada em cima de `feat/importar-exportar` (commit `47ec1a1`). Só visual: os dados são os mesmos de antes.

**Feito**
- Boas-vindas com foto, nome e valor estimado da coleção (`useCollectionValue`, agora usado também pelo perfil).
- Anel de progresso da Pokédex, com barras por região.
- Cards coloridos com contagem animada (total de cartas, fichários, decks e Excesso).
- Atalhos em blocos, com a câmera em destaque.
- Últimas cartas em leque no PC e em carrossel no celular, com "há N dias".
- Esqueletos durante a carga e estado de coleção vazia.

**Testado**
- Navegador em 1280 e 360 px, nos temas claro e escuro, sem rolagem lateral no celular.
- O modo Auto reconheceu o celular pela largura.
- Console sem erros, 43 testes e build.
- Achados da revisão de React corrigidos: contraste do cabeçalho, esqueleto dentro de `<p>`, decks com erro, foco por teclado, "ontem" por dia de calendário e anel em 0%.

**Ocorrência:** outra sessão trocou a pasta para `feat/colar-imagem-carta` enquanto a importação ainda não tinha commit, e o commit dela foi parar nessa branch. Foi corrigido só no git local, nada foi enviado:
- a importação foi para `feat/importar-exportar` (`47ec1a1`);
- `feat/colar-imagem-carta` voltou a ter só `a0cb127`.

Conferir a branch antes de cada commit.


### 18/12/2026 — reconhecimento de imagem colada

`CardSearch.jsx` recebe a foto no evento de colagem e usa o OCR existente. A seleção da edição é manual. [Escopo e roteiro](openspec/changes/colar-imagem-carta/proposal.md). No Chromium, a leitura local identificou Riolu e a lista incluiu 076/132 com respostas públicas da TCGdex reproduzidas no teste. Também foram conferidos texto colado, imagem inválida e troca para busca digitada durante a leitura. A sessão foi simulada. Os 43 testes Node passaram na última execução e o build gerou o aviso de tamanho do pacote principal. Falta validar em celular físico.

### 18/12/2026 — importar e exportar em massa (Claude)

Plano aprovado: PDF pela opção A ("Salvar como PDF" do navegador, sem biblioteca nova), e a importação só cria deck novo. Branch `feat/importar-exportar`.

**Feito**
- `lib/ptcgl.js`: lê e gera a lista do PTCGL, agrupa linhas repetidas (até 60 cópias) e compara nomes.
- `lib/deckImport.js`: procura cada carta pela sigla e pelo número e confere o nome. Quando o número é de outra carta, pede para escolher a versão. Se não achar, busca pelo nome em inglês. Se a TCGdex não responder, oferece "Tentar de novo".
- `DeckImportDialog`: tela de revisão.
- `createDeckWithCards`: só grava campos com formato conhecido. Se a gravação falhar, apaga o deck e avisa se a limpeza falhar.
- `ExportMenu`, `lib/inventory.js` (preço pago só das views privadas; valor com a origem: manual, mercado, sem cotação ainda ou sem preço), `lib/exportCsv.js` e `PrintInventoryPage`.

**Testado**
- 38 testes Node e o build.
- Busca com uma lista real em cerca de 1,5 s:
  - as siglas foram achadas exatas, incluindo `PR-SV` e `Basic {L} Energy SVE 4`;
  - as linhas repetidas foram somadas;
  - `Charizard ex SVI 57` foi apontada como outra carta (Wugtrio).
- Regras de acesso de `decks` e `deck_cards` conferidas no banco, só leitura.

**Testado logado (18/12)**
- Importação pela tela, com uma lista de 9 linhas:
  - 6 cartas encontradas, 2 para conferir (Charizard com número de outra carta e Rare Candy sem sigla) e 1 linha ignorada;
  - linhas repetidas somadas;
  - quantidade editada (apagar e digitar);
  - versão trocada;
  - deck criado privado, com 26 cartas em inglês.
- A lista do PTCGL exportada e reimportada achou as 8 cartas com os mesmos ids.
- Coleção: 724 cartas em ~8 s. As cartas "sem cotação ainda" caíram de 147 para 65 na 2ª geração, como esperado.
- Excesso: 219 cartas em 108 espaços. O nome passou a vir da TCGdex quando o espaço não tem Pokémon nem observação; antes saía o nome da coleção.
- Página do PDF: sem o menu e com as imagens.
- Privacidade e erros:
  - o fichário de outra pessoa foi recusado;
  - um endereço inválido mostra "Endereço inválido.";
  - o console ficou sem erros.
- A energia básica de SVE fica sem imagem porque a TCGdex não tem a imagem.

**Pendente**
- Os limites de nome, imagem e tipo em `deck_cards` existem só no app, sem constraint no banco.

**Dados de teste:** o deck "TESTE importação (apagar)" foi criado e apagado. Não ficou nada no banco.

**Depois, no mesmo dia**
- Lista copiada do Limitless: cabeçalho `Pokémon (19.15)` e quantidades com média (`3.46`).
- A média é arredondada. As que ficam em 0 entram desmarcadas, com a média ao lado, para o usuário incluir.
- Botão "Colar da área de transferência".
- Testado com a lista do deck 332 do Limitless: 40 cartas encontradas em 3,7 s, 17 desmarcadas e 58 cartas.
- Testado também: marcar uma carta inclui 1 cópia, e fechar pergunta antes de descartar.
- Liga Pokémon: descartado a pedido do usuário. O site bloqueia o acesso automático com uma verificação anti-robô (Cloudflare), e não chegamos a ver os formatos de "copiar" e "baixar" o deck.

### 18/12/2026 — documentação e materiais para o Claude

Atualizamos as instruções, o estado do projeto e os guias. O pacote inclui os dois GLB e o PNG originais. A conferência estrutural identificou as animações dos modelos. A validação visual da tampa continua pendente.

O código local passou nos 15 testes Node e no build de produção com `--configLoader runner`. O Vite apontou o pacote principal de 893,84 kB acima do limite de aviso de 500 kB. Nesta entrega não houve mudança de código, gravação no banco, publicação ou merge na main.

### Após a publicação de 16/12 — montagem de decks

Uma lista parcialmente removida foi recuperada a partir de uma captura enviada pelo usuário. A operação restaurou a composição do deck sem alterar o estoque. A aplicação ainda não guarda versões anteriores da lista. Antes de editar uma lista real, confira a versão atual e guarde uma cópia das quantidades e edições. Sugestões de estratégia não autorizam alterações nos registros.


### 16/12/2026 — cópias soltas e origens do deck

A branch `feat/origens-cartas-deck` partiu de `ee4db3a`. A tentativa anterior de migração não havia criado a tabela. Aplicamos `deck_card_sources`, confirmamos RLS ativa e acesso anônimo bloqueado e publicamos `fb55c87`. O domínio serviu o novo pacote e a tela de login.

Só o Excesso começa marcado. O usuário pode selecionar espaços ou desmarcar qualquer um e somar cópias soltas. As escolhas são privadas por pessoa, deck e edição. A Pokédex e suas folhas extras ficam fora. O total e os desejos acompanham o saldo sem movimentar cartas.

Passaram 15 testes Node, build com aviso de tamanho, cinco roteiros Chromium com respostas simuladas e teste local em PostgreSQL 18 com duas contas fictícias. Também testamos o pacote de produção com respostas simuladas em PC, celular, visitante e falha de consulta. Não gravamos cartas reais nos testes.

### 15/12/2026 — integração publicada e cartas físicas

A Vercel recebeu `ee4db3a` no deploy `dpl_CoHhNeYqDWjWcfNog7RX8h5bMUhF`. Depois aplicamos `physical_cards` no Supabase e conferimos as permissões. Os dados de compra ficam restritos ao dono. A versão de 16/12 inclui essa integração.

### 15/12/2026 — separação das branches

Testadas em sequência e isoladamente sobre d1980a3, com build e Chromium usando dados simulados.

- `feat/cartas-faltantes-deck` (0d436fd) — contagem, exclusão da Pokédex e envio aos desejos.
- `feat/painel-home` (ac0c5dc) — resumo, modo, zoom, atalhos e câmera sem permissão.
- `feat/dados-carta-fisica` (d422512) — edição, valores, visitante e migração em PostgreSQL 18 local com esquema reduzido.
- `feat/filtros-galeria` (9ffc679) — combinações e limpeza em 320, 360 e 1280 px.
- `fix/links-publicos` (8b19d6e) — cópia automática e manual.

Integração local conferida contra os 48 arquivos originais. Build com aviso de tamanho, 11 testes e os cinco roteiros de navegador passaram. Nenhuma alteração na main, push, publicação ou SQL em produção.

### 15/12/2026 — links públicos

Fichários, Excesso, Pokédex, decks, desejos e perfil usam o domínio público configurável por VITE_PUBLIC_SITE_URL. Publicado diretamente na Vercel (dpl_7pdSi33APES1kKCbQMBNjr5N9qau) sobre d1980a3 com apenas a correção, sem push ou SQL. Onze testes passaram e os builds concluíram com aviso de tamanho. Chromium confirmou cópia automática e manual localmente e em produção, com nove imagens do Excesso sem login.

### 15/12/2026 — filtros das galerias

Tipos e gerações da PokéAPI adicionados ao catálogo local. Nome parcial, tipo, geração, raridade e idioma combinam com os filtros anteriores. Os critérios de carta exigem uma mesma edição e a galeria exibe a correspondente. Dez testes passaram. Build com aviso de tamanho. Chromium com dados simulados validou o build e o Vite em 320, 360 e 1280 px, incluindo paginação, limpeza, imagem da edição sem destaque e ausência de consultas ao filtrar. Sem alteração no banco ou publicação.

### 15/12/2026 — dados da carta física

Estado, empresa, nota, preço pago e data na Pokédex, nos fichários e no Excesso. Resultado por unidade com valor manual ou PKX-1. Compra privada em cards e folhas.slot_purchases, lida pelas views my_physical_cards e my_physical_pages. Build com aviso de tamanho e seis testes passaram. PostgreSQL 18 temporário com esquema reduzido confirmou permissões, isolamento e restrições. Chromium com respostas simuladas confirmou edição, selo, preço manual, mercado e acesso público, além de Home e decks. Sem SQL ou publicação em produção.

### 15/12/2026 — painel inicial

O início usa a coleção do perfil, conta fichários pessoais e decks e exibe as seis últimas cartas com data conhecida. Novas inclusões nos fichários e no Excesso guardam added_at no espaço. O menu acompanha a largura na Home e aceita escolha por mode. Build passou com aviso de tamanho. Chromium com dados simulados em 320 e 1280 px validou contagem, ordem, zoom, modos, atalhos, câmera sem permissão, coleção vazia e falha de leitura. Regressão de decks passou. Sem publicação.

### 15/12/2026 — exclusão da Pokédex nos decks

A conferência dos decks ignora a Pokédex e suas folhas extras. Perfil e sets mantêm a coleção completa. Build e três testes passaram. Chromium com dados simulados confirmou a ausência de consulta a cards, o filtro das folhas extras e o envio das faltantes em PC e celular. Sem publicação.

### 15/12/2026 — cartas faltantes do deck

O detalhe do deck compara a coleção de quem está conectado por edição TCGdex, somando idiomas e descontando cópias já usadas. O atalho envia um desejo por edição faltante e preserva entradas existentes. Três testes de lógica e build passaram, com aviso de tamanho do pacote. Chromium com respostas simuladas em 360 e 1280 px confirmou contagem, edição, leitura pública, falha de consulta, deck completo e desejos repetidos. Sem mudança no banco ou publicação.

### 15/12/2026 — produção

Após autorização, push para main e deploy direto do mesmo commit na Vercel. Consulta pública retornou 464 destaques e nenhum fichário indevido. Teste anônimo no domínio final carregou as nove imagens da primeira folha de 114 em 360 px. Filtros confirmados no pacote publicado e testados localmente com dados simulados, pois o Excesso é privado.

### 15/12/2026 — filtros do Excesso

Painel por nome, número, região, coleção e presença de carta. Build passou com aviso de tamanho. Chromium com dados simulados em 320, 360 e 1280 px confirmou paginação, filtros combinados, limpeza, edição da quantidade no espaço original e leitura pública. Sem mudanças no banco nem publicação.

### 15/12/2026 — PRE, CRI e PFL

Conferida uma cópia de cada carta adicionada (Shaymin PRE, Skuntank e Ferrothorn CRI, Toxel PFL). Mantidas as três cópias de Shaymin DLR. A próxima carta inédita precisa de uma nova folha.

### 15/12/2026 — Wishiwashi ex

Confirmada uma cópia de DLR 029/103 e o total de 215 cartas no Excesso. Manter a distinção entre versões nos próximos lotes.

### 15/12/2026 — Pokémon de DLR, parte 3

Somadas 41 cópias em 25 espaços existentes e cadastradas 11 cópias em 9 novos espaços. A releitura confirmou todas as quantidades e 103 cartas distintas. Manter a identificação por coleção e número nos próximos lotes.

### 15/12/2026 — link da Pokédex

O link consultava somente as folhas extras. A visualização agora monta as folhas numeradas em modo de leitura e mantém as extras no fim. Menu ajustado para telas estreitas. Build passou com aviso de tamanho. Chromium com respostas simuladas validou outra conta, visitante sem login, navegação, ficha privada e fichário comum. Próximo passo após autorização para integração é testar docs/sql/shared_pokedex.sql com as permissões reais antes de publicar. Nenhuma alteração no banco ou na Vercel.

### 15/12/2026 — Pokémon de DLR, parte 2

Somadas 28 cópias em 18 espaços existentes e cadastradas 39 cópias em 20 novos espaços. A releitura confirmou as 94 cartas distintas e suas quantidades. Aguardar a próxima parte.

### 15/12/2026 — Pokémon de DLR, parte 1

Adicionadas 52 cópias de 39 cartas. A releitura confirmou todas as quantidades e 74 imagens distintas em 74 espaços ocupados. Aguardar a próxima parte.

### 15/12/2026 — Pokémon de PBL

Adicionadas 25 cartas de 22 espécies. A releitura confirmou os 22 registros do lote e as quantidades. Segue pendente o teste entre sessões.

### 15/12/2026 — Excesso

Conferidas 18 cópias em 13 espaços no Supabase, incluindo uma de cada número de 094 a 097 de DLR. A próxima validação do aplicativo continua sendo o teste entre sessões.

### 14/12/2026 — atualização automática

O histórico do Claude registra que a carta de teste apareceu e sumiu sem recarregar a galeria. No Excesso, a leitura pausou com o espaço aberto e voltou ao fechar. O teste deixou uma folha vazia no Excesso. Nenhuma exclusão foi feita nesta retomada.

### 14/12/2026 — retomada no Codex

Conferidos o histórico, as rotas e o Git local. Instruções do Codex e do Claude alinhadas, guias indexados e duas deckboxes e uma imagem recuperadas de Downloads. O build de produção passou com aviso de tamanho do pacote principal (831 kB minificado). Os testes de navegador acima são da sessão anterior. Retomar pela seção “Agora”.
