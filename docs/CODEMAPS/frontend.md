<!-- Generated: 2026-12-09 | Files scanned: 28 | Token estimate: ~650 -->
# Frontend

## Rotas (src/App.jsx)
```
/login, /register            públicas
/ficharios/:id               pública (fichário público) ou do dono
/decks/:id                   pública (deck público) ou do dono
/desejos/:userId             WishlistPage      lista de desejos pública (só leitura) ou do dono
<AuthGuard>
  /                          HomePage          escolhe modo PC ou Mobile
  /pc                        GalleryPage       Pokédex PC (2 páginas por visualização)
  /mobile                    MobileGalleryPage Pokédex celular (1 página) + scanner
  /pokemon/:id               PokemonDetailPage cartas de um Pokémon (CRUD em `cards`)
  /ficharios                 FichariosPage     "Meus" + "Explorar" (públicos)
  /ficharios/new             NewFicharioPage   nome, colunas × linhas (fixo), visibilidade
  /perfil                    ProfilePage       nome, avatar, valor da coleção + top 10
  /excesso                   ExcessoPage       cria/abre __excesso__ e renderiza FicharioDetailPage
  /decks                     DecksPage         deckboxes do usuário
  /desejos                   WishlistPage      minha lista de desejos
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
src/components/CameraScanner.jsx (~340) câmera + tesseract.js → TCGdex (helpers de OCR vêm de lib/cardOcr.js)
src/pages/WishlistPage.jsx /desejos (dono) e /desejos/:userId (pública): falta/conseguidas, observação, visibilidade
src/lib/wishlist.js listWishlist, getWishlistSettings, addToWishlist (evento wishlist:changed), removeFromWishlist, setObtained, updateNote
src/components/CollectionValue.jsx valor total da coleção + top 10 (ProfilePage)
src/lib/cardOcr.js recognizeCard(file): OCR da foto enviada → candidatos TCGdex (CardForm e SlotModal preenchem os campos)
src/lib/prices.js getRates, getCardPrices (cache card_prices 24 h), unitValue, totalValue, formatBRL
src/components/CardSearch.jsx busca rápida por nome/número
src/lib/tcgdex.js parseCardNumber, findCardsByNumber, findCardsByName, fetchCardVariants, getCardDetails

## Estado
- Sessão: contexts/AuthContext.jsx → useAuth() { session, profile, avatar }
- Tema: hooks/useTheme.js (classe .dark no <html>)
- Formato da Pokédex: hooks/useUserSettings.js → localStorage `pokedex-settings-<userId>` { pc:{cols,rows}, mobile:{cols,rows} }
- Filtros e página da Pokédex: query string (min, max, region, collection, status, cols, rows, page)
- Fichários: estado local da página, gravação otimista direto no Supabase

## Estilo
Tailwind 4 (@tailwindcss/vite). Utilitários próprios em src/index.css:
bg-por-do-sol, card-por-do-sol, superficie-vidro, capa-fichario, folha-fichario, bolso-fichario.
Modo escuro por classe (`@custom-variant dark`).
