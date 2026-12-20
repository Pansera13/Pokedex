# Frontend

## Rotas (src/App.jsx)
```
/login, /register            públicas
/ficharios/:id               pública (fichário público) ou do dono
/decks/:id                   pública (deck público) ou do dono
/desejos/:userId             WishlistPage      lista de desejos pública (só leitura) ou do dono
/u/:userId                   PublicProfilePage
<AuthGuard>
  /                          HomePage          resumo, últimas cartas, câmera e atalhos
  /pc                        GalleryPage       Pokédex PC (2 páginas por visualização)
  /mobile                    MobileGalleryPage Pokédex celular (1 página) + scanner
  /pokemon/:id               PokemonDetailPage cartas de um Pokémon (CRUD em `cards`)
  /ficharios                 FichariosPage     "Meus" + "Explorar" (só o que é público: perfis — components/PublicPeople.jsx —, fichários inclusive Pokédex/Excesso e decks)
  /ficharios/new             NewFicharioPage   nome, colunas × linhas (fixo), visibilidade
  /perfil                    ProfilePage       nome, avatar, valor + top 10, estatísticas, medalhas
  /excesso                   ExcessoPage       cria/abre __excesso__ e renderiza FicharioDetailPage
  /decks                     DecksPage         deckboxes do usuário
  /desejos                   WishlistPage      minha lista de desejos
  /sets                      SetsPage          coleções
  /sets/:id                  SetDetailPage     progresso da coleção
  /trocas                    TradesPage        trocas
```
Todas as rotas ficam dentro de `AppShell` (h-dvh): `TopNav` no topo (Pokédex · Fichários · Excesso · Decks · Desejos · busca · avatar · tema · sair, só com sessão) e `<main>` rolável abaixo.

## Páginas → componentes
```
GalleryPage        → Binder, FilterPanel, PokemonCard
MobileGalleryPage  → Binder, FilterPanel, PokemonCard, CameraScanner
TopNav             → CardSearch, UserAvatar, ThemeToggle
ExcessoPage        → FicharioDetailPage (id do __excesso__)
FicharioDetailPage → Binder, SlotModal (interno), CameraScanner
PokemonDetailPage  → CardList, CardForm
```

## Key Files
src/pages/FicharioDetailPage.jsx (~950 linhas) folhas lado a lado, mesclar/desmesclar espaços, SlotModal com busca TCGdex
src/pages/GalleryPage.jsx (~410) Pokédex PC, filtros na URL, folhas extras
src/pages/MobileGalleryPage.jsx (~420) Pokédex celular, folhas extras, botão de câmera
src/components/Binder.jsx visual de fichário: Binder, BinderPage, EmptyPocket, binderChromeW/H
src/components/CameraScanner.jsx (~470) câmera + tesseract.js → TCGdex (helpers de OCR vêm de lib/cardOcr.js). Prop `batchDestination` liga o "Modo lote"; `onBatchSaved` roda ao fechar se algo foi salvo
src/components/OpeningHandDialog.jsx "Comprar mão" do deck: 7 cartas, mulligan automático, chance de Básico (lib/openingHand.js; estágio pela TCGdex)
src/components/PokemonEvolution.jsx altura, peso e cadeia de evolução na página do Pokémon (lib/pokeapi.js, PokéAPI)
src/components/PhysicalCard.jsx Psa10Reference: referência PSA 10 da CardZ (lib/cardz.js) quando a graduação é PSA
src/components/DeckFormatBadges.jsx selos Standard/Expanded do deck (lib/deckLegality.js + loadDeckLegality em lib/decks.js; TCGdex getCardLegality/findLegalReprint)
src/components/MoveCardDialog.jsx "Mover para…": destino (fichário/Excesso) + mapa de espaços livres → moveCard (lib/ficharios.js; regras em lib/cardMove.js). MoveDropPanel.jsx: painel de soltar ao arrastar no PC. hooks/useMoveDestinations.js lista os destinos
src/components/BinderTemplatePicker.jsx modelo do Novo Fichário (Em branco / Pokédex por região / Set inteiro) → folhas com `slot.reserved` (lib/binderTemplates.js)
src/components/DuplicateFormatDialog.jsx "Duplicar com outro formato" do fichário: formato, nome, prévia (movidas/mesclas apagadas) → lib/binderDuplicate.js (regras puras em lib/binderReformat.js)
src/components/ScanQueue.jsx fila do modo lote: quantidade, Corrigir/Remover, destino (Pokédex/Excesso/fichário), "Salvar todas" → lib/batchSave.js (regras puras em lib/batchPlacement.js)
src/pages/WishlistPage.jsx /desejos (dono) e /desejos/:userId (pública): falta/conseguidas, observação, visibilidade
src/lib/wishlist.js listWishlist, getWishlistSettings, addToWishlist (evento wishlist:changed), removeFromWishlist, setObtained, updateNote
src/pages/TradesPage.jsx /trocas: Sugestões (+ busca por Pokémon) · Recebidas · Enviadas
src/components/TradeDialog.jsx montar proposta; src/lib/trades.js cruzamento + ações; src/lib/pokemonNames.js nome → Pokémon
src/pages/SetsPage.jsx /sets: todos os sets da TCGdex (busca pt/en, ?meus=1) com barra oficial + barra de secretas
src/pages/SetDetailPage.jsx /sets/:id: grade do set (?filtro=tenho|faltam), ✓ nas que tenho, ⭐ e "adicionar as que faltam" na lista de desejos
src/components/SetProgressBar.jsx barra; src/lib/tcgdex.js listSets/getSetCards; src/lib/sets.js isSecretCard/ownedBySet/setCompletion
src/hooks/useAutoRefresh.js releitura a cada 15 s (paused, key, isStale); src/lib/collectionEvents.js aviso entre abas + keepIfSame
src/hooks/usePokedexCards.js cartas da galeria PC/celular (só do usuário, relidas a cada 15 s)
src/components/DeckImportDialog.jsx importar deck do PTCGL (colar/.txt → revisão → deck novo); src/lib/ptcgl.js ler/gerar lista; src/lib/deckImport.js busca na TCGdex
src/components/ExportMenu.jsx "Exportar ▾" (CSV, PDF, lista PTCGL); src/lib/inventory.js dados do inventário; src/lib/exportCsv.js CSV
src/pages/PrintInventoryPage.jsx /imprimir/colecao | /imprimir/fichario/:id | /imprimir/deck/:id (fora do AppShell, para imprimir/salvar PDF)
src/pages/HomePage.jsx painel (boas-vindas com valor, anel da Pokédex por região, cards de resumo, atalhos, últimas cartas em leque/carrossel); src/components/ProgressRing.jsx anel; src/hooks/useCollectionValue.js valor da coleção (Home e perfil)
src/lib/social.js getLikes/setLiked/likeCounts, listComments/addComment/deleteComment, recentCards (feed)
src/components/LikeButton.jsx, Comments.jsx, RecentFeed.jsx curtir, comentários (gaveta no fichário, fim da página no deck), feed no Explorar
src/hooks/useCollection.js carga única da coleção (cards + espaços de fichários) para o perfil
src/lib/stats.js pokedexProgress (coleção toda, por região), countBy, cardsPerMonth
src/lib/sets.js tamanho oficial dos sets na TCGdex (cache 7 dias) + setProgress
src/lib/achievements.js regras das medalhas (Pokédex %, regiões, coleções completas, cartas por mês)
src/lib/cardLabels.js LANGUAGES e RARITIES (rótulos pt-BR)
src/components/CollectionStats.jsx e Achievements.jsx seções do perfil
src/components/CollectionValue.jsx valor total da coleção + top 10 (ProfilePage)
src/lib/cardOcr.js recognizeCard(file): OCR da foto enviada → candidatos TCGdex (CardForm e SlotModal preenchem os campos)
src/lib/prices.js getRates, getCardPrices (cache card_prices 24 h), unitValue, totalValue, formatBRL
src/components/CardSearch.jsx busca rápida por nome/número
src/lib/tcgdex.js parseCardNumber, findCardsByNumber, findCardsByName, fetchCardVariants, getCardDetails

## Estado
- Sessão: contexts/AuthContext.jsx → useAuth() { session, profile, avatar }
- Tema: hooks/useTheme.js (classe .dark no <html>)
- Formato da Pokédex: hooks/useUserSettings.js → localStorage `pokedex-settings-<userId>` { pc:{cols,rows}, mobile:{cols,rows} }
- Filtros e página da Pokédex: query string (min, max, region, collection, status, name, type, generation, rarity, language, cols, rows, page)
- Fichários: estado local da página, gravação otimista direto no Supabase

## Estilo
Tailwind 4 (@tailwindcss/vite). Utilitários próprios em src/index.css:
bg-por-do-sol, card-por-do-sol, superficie-vidro, capa-fichario, folha-fichario, bolso-fichario.
Modo escuro por classe (`@custom-variant dark`).

## Componentes e dados

- `DeckDetailPage` abre `DeckSourcesDialog`. `lib/deckCollection.js` distribui cópias disponíveis e calcula o que falta.
- `CardForm` e os espaços dos fichários usam `PhysicalCard.jsx` e `lib/physicalCard.js` para os dados físicos e o resultado por cópia.
- `FilterPanel` combina nome, tipos e geração do Pokémon com os dados da mesma carta nas duas galerias.
