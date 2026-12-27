# Frontend

## Rotas (src/App.tsx)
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
  /ficharios                 FichariosPage     "Meus" + "Explorar" (só o que é público: perfis — components/PublicPeople.tsx —, fichários inclusive Pokédex/Excesso e decks)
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
src/pages/FicharioDetailPage.tsx (~950 linhas) folhas lado a lado, mesclar/desmesclar espaços, SlotModal com busca TCGdex
src/pages/GalleryPage.tsx (~410) Pokédex PC, filtros na URL, folhas extras
src/pages/MobileGalleryPage.tsx (~420) Pokédex celular, folhas extras, botão de câmera
src/components/Binder.tsx visual de fichário: Binder, BinderPage, EmptyPocket, binderChromeW/H
src/components/CameraScanner.tsx (~470) câmera + tesseract.js → TCGdex (helpers de OCR vêm de lib/cardOcr.ts). Prop `batchDestination` liga o "Modo lote"; `onBatchSaved` roda ao fechar se algo foi salvo
src/components/OpeningHandDialog.tsx "Comprar mão" do deck: 7 cartas, mulligan automático, chance de Básico (lib/openingHand.ts; estágio pela TCGdex)
src/components/PokemonEvolution.tsx altura, peso e cadeia de evolução na página do Pokémon (lib/pokeapi.ts, PokéAPI)
src/components/PhysicalCard.tsx Psa10Reference: referência PSA 10 da CardZ (lib/cardz.ts) quando a graduação é PSA
src/components/DeckFormatBadges.tsx selos Standard/Expanded do deck (lib/deckLegality.ts + loadDeckLegality em lib/decks.ts; TCGdex getCardLegality/findLegalReprint)
src/components/MoveCardDialog.tsx "Mover para…": destino (fichário/Excesso) + mapa de espaços livres → moveCard (lib/ficharios.ts; regras em lib/cardMove.ts). MoveDropPanel.tsx: painel de soltar ao arrastar no PC. hooks/useMoveDestinations.ts lista os destinos
src/components/BinderTemplatePicker.tsx modelo do Novo Fichário (Em branco / Pokédex por região / Set inteiro) → folhas com `slot.reserved` (lib/binderTemplates.ts)
src/components/DuplicateFormatDialog.tsx "Duplicar com outro formato" do fichário: formato, nome, prévia (movidas/mesclas apagadas) → lib/binderDuplicate.ts (regras puras em lib/binderReformat.ts)
src/components/ScanQueue.tsx fila do modo lote: quantidade, Corrigir/Remover, destino (Pokédex/Excesso/fichário), "Salvar todas" → lib/batchSave.ts (regras puras em lib/batchPlacement.ts)
src/pages/WishlistPage.tsx /desejos (dono) e /desejos/:userId (pública): falta/conseguidas, observação, visibilidade
src/lib/wishlist.ts listWishlist, getWishlistSettings, addToWishlist (evento wishlist:changed), removeFromWishlist, setObtained, updateNote
src/pages/TradesPage.tsx /trocas: Sugestões (+ busca por Pokémon) · Recebidas · Enviadas
src/components/TradeDialog.tsx montar proposta; src/lib/trades.ts cruzamento + ações; src/lib/pokemonNames.ts nome → Pokémon
src/pages/SetsPage.tsx /sets: todos os sets da TCGdex (busca pt/en, ?meus=1) com barra oficial + barra de secretas
src/pages/SetDetailPage.tsx /sets/:id: grade do set (?filtro=tenho|faltam), ✓ nas que tenho, ⭐ e "adicionar as que faltam" na lista de desejos
src/components/SetProgressBar.tsx barra; src/lib/tcgdex.ts listSets/getSetCards; src/lib/sets.ts isSecretCard/ownedBySet/setCompletion
src/hooks/useAutoRefresh.ts releitura a cada 15 s (paused, key, isStale); src/lib/collectionEvents.ts aviso entre abas + keepIfSame
src/hooks/usePokedexCards.ts cartas da galeria PC/celular (só do usuário, relidas a cada 15 s)
src/components/DeckImportDialog.tsx importar deck do PTCGL (colar/.txt → revisão → deck novo); src/lib/ptcgl.ts ler/gerar lista; src/lib/deckImport.ts busca na TCGdex
src/components/ExportMenu.tsx "Exportar ▾" (CSV, PDF, lista PTCGL); src/lib/inventory.ts dados do inventário; src/lib/exportCsv.ts CSV
src/pages/PrintInventoryPage.tsx /imprimir/colecao | /imprimir/fichario/:id | /imprimir/deck/:id (fora do AppShell, para imprimir/salvar PDF)
src/pages/HomePage.tsx painel (boas-vindas com valor, anel da Pokédex por região, cards de resumo, atalhos, últimas cartas em leque/carrossel); src/components/ProgressRing.tsx anel; src/hooks/useCollectionValue.ts valor da coleção (Home e perfil)
src/lib/social.ts getLikes/setLiked/likeCounts, listComments/addComment/deleteComment, recentCards (feed)
src/components/LikeButton.tsx, Comments.tsx, RecentFeed.tsx curtir, comentários (gaveta no fichário, fim da página no deck), feed no Explorar
src/hooks/useCollection.ts carga única da coleção (cards + espaços de fichários) para o perfil
src/lib/stats.ts pokedexProgress (coleção toda, por região), countBy, cardsPerMonth
src/lib/sets.ts tamanho oficial dos sets na TCGdex (cache 7 dias) + setProgress
src/lib/achievements.ts regras das medalhas (Pokédex %, regiões, coleções completas, cartas por mês)
src/lib/cardLabels.ts LANGUAGES e RARITIES (rótulos pt-BR)
src/components/CollectionStats.tsx e Achievements.tsx seções do perfil
src/components/CollectionValue.tsx valor total da coleção + top 10 (ProfilePage)
src/lib/cardOcr.ts recognizeCard(file): OCR da foto enviada → candidatos TCGdex (CardForm e SlotModal preenchem os campos)
src/lib/prices.ts getRates, getCardPrices (cache card_prices 24 h), unitValue, totalValue, formatBRL
src/components/CardSearch.tsx busca rápida por nome/número
src/lib/tcgdex.ts parseCardNumber, findCardsByNumber, findCardsByName, fetchCardVariants, getCardDetails

## Estado
- Sessão: contexts/AuthContext.tsx → useAuth() { session, profile, avatar }
- Tema: hooks/useTheme.ts (classe .dark no <html>)
- Formato da Pokédex: hooks/useUserSettings.ts → localStorage `pokedex-settings-<userId>` { pc:{cols,rows}, mobile:{cols,rows} }
- Filtros e página da Pokédex: query string (min, max, region, collection, status, name, type, generation, rarity, language, cols, rows, page)
- Fichários: estado local da página, gravação otimista direto no Supabase

## Estilo
Tailwind 4 (@tailwindcss/vite). Utilitários próprios em src/index.css:
bg-por-do-sol, card-por-do-sol, superficie-vidro, capa-fichario, folha-fichario, bolso-fichario.
Modo escuro por classe (`@custom-variant dark`).

## Componentes e dados

- `DeckDetailPage` abre `DeckSourcesDialog`. `lib/deckCollection.ts` distribui cópias disponíveis e calcula o que falta.
- `CardForm` e os espaços dos fichários usam `PhysicalCard.tsx` e `lib/physicalCard.ts` para os dados físicos e o resultado por cópia.
- `FilterPanel` combina nome, tipos e geração do Pokémon com os dados da mesma carta nas duas galerias.
