# Design

## Context

O app tem hoje duas rotas protegidas: `/` (GalleryPage — fichário para PC) e `/pokemon/:id` (detalhes). Após o login o usuário cai direto na galeria PC. A proposta introduz uma `HomePage` em `/` e move a galeria PC para `/pc`.

Ver `proposal.md — Why` para motivação.

## Goals / Non-Goals

**Goals:**
- Tela inicial simples com 2 botões após login.
- Galeria mobile: grid 2 colunas, scroll contínuo, filtros colapsáveis.
- Reutilizar `FilterPanel`, `PokemonCard` e `PokemonDetailPage` existentes.
- Filtros persistidos em URL params (igual à versão PC).

**Non-Goals:**
- Detecção automática de dispositivo (o usuário escolhe o modo manualmente).
- Versão mobile do formulário de cadastro de carta (reutiliza o modal existente).
- PWA / modo offline.

## Decisions

### 1. Tela inicial como rota `/` em vez de modal ou redirect automático

Colocar a seleção em `/` mantém o fluxo de navegação limpo: login → `/` → escolha → `/pc` ou `/mobile`. Redirect automático baseado em user-agent seria frágil e tiraria o controle do usuário. O usuário pode escolher o modo que preferir independentemente do dispositivo.

### 2. Galeria PC movida para `/pc`

A `GalleryPage` existente não muda; apenas sua rota muda de `/` para `/pc`. Isso evita duplicação de código e garante que todos os bugs já resolvidos (scroll, paginação, filtros) continuem funcionando.

### 3. `MobileGalleryPage` como componente independente (não fork da GalleryPage)

A galeria mobile tem comportamento suficientemente diferente (sem paginação, sem formato de fichário, filtros colapsáveis) para justificar um componente próprio. Compartilha `FilterPanel` e `PokemonCard` existentes via import normal.

### 4. Grid mobile fixo em 2 colunas com `grid-cols-2`

Tailwind `grid grid-cols-2 gap-2` com cards de altura fixa via `aspect-[2/3]` garante proporção correta independente da largura da tela. Sem `cm` fixos — usa largura relativa ao viewport para ser responsivo.

### 5. Filtros colapsáveis via estado local `showFilters`

Um `useState(false)` controla a visibilidade do `FilterPanel`. Um botão no header da galeria mobile alterna o estado. Simples, sem biblioteca extra.

### 6. Scroll contínuo: `overflow-auto` na janela, não em container fixo

A galeria mobile usa `min-h-screen` com scroll natural do navegador (window scroll), diferente da versão PC que usa `h-screen overflow-hidden` com scroll interno. Isso aproveita o comportamento padrão mobile de scroll e pull-to-refresh do browser.

## Risks / Trade-offs

- **Listas muito longas no mobile** → 1025 cards renderizados de uma vez pode ser lento em dispositivos antigos. Mitigação: `loading="lazy"` já está nos `<img>` dos cards. Se necessário, virtualização pode ser adicionada em change futura.
- **Usuário PC que acessa `/mobile` por engano** → o botão "Voltar" na galeria mobile leva de volta à `HomePage`. Baixo impacto.
