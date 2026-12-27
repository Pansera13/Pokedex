# Arquitetura

`useMode` detecta celular até 767 px. A Home permite `?mode=pc` e `?mode=mobile`. As rotas /pc e /mobile abrem diretamente cada galeria.

`useCollection` agrega a coleção. A comparação de decks em `lib/deckCollection.ts` usa só Excesso, fichários escolhidos e cópias soltas. O ajuste fica separado da receita e do estoque.

SPA React 19 + Vite, sem backend próprio. Supabase faz o papel do backend
(Auth, Postgres com RLS, Storage). Deploy na Vercel com rewrite de tudo para /index.html.

```
Navegador (React SPA)
  ├─ supabase-js ──► Supabase Auth      (login/cadastro, sessão)
  │               ├► Postgres + RLS     (cards, ficharios, folhas, profiles)
  │               └► Storage            (card-images, slot-images, avatars, placeholder-cards)
  ├─ fetch ───────► api.tcgdex.net/v2   (busca de cartas por nome/número, variantes de idioma)
  └─ tesseract.js ► OCR local           (CameraScanner lê nome/número da carta)
```

## Entrada
src/main.tsx → <AuthProvider> + <BrowserRouter> → src/App.tsx (rotas)

## Dois "modos" de tela
`?mode=pc` e `?mode=mobile` mudam o layout das mesmas telas (fichários),
e há páginas separadas para a Pokédex: /pc (GalleryPage) e /mobile (MobileGalleryPage).

## Fichários
- Pokédex fixa: lista os 1025 Pokémon de src/data/pokemon.json com a carta destaque de `cards`.
  Formato colunas × linhas livre (salvo no localStorage), 2 páginas por visualização no PC.
  Tem "folhas extras" guardadas num fichário oculto chamado `__pokedex_extra__`.
- Fichários do usuário: formato colunas × linhas definido na criação e fixo depois;
  toda folha nova usa esse formato. PC mostra 2 folhas lado a lado, celular 1.
- Visual comum: src/components/Binder.tsx (capa, folhas, espiral, bolsos) + utilitários
  `capa-fichario`, `folha-fichario`, `bolso-fichario` em src/index.css.

## Specs
openspec/changes/ guarda as propostas já implementadas (auth, coleções, mobile, perfil,
visibilidade, busca por idioma, descoberta de fichários públicos).
