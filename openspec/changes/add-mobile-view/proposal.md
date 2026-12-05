# Proposal

## Why

A galeria atual foi projetada para desktop — layout de fichário com paginação e grade configurável — e fica ilegível em telas pequenas. Adicionar uma tela inicial de seleção de modo e uma versão mobile permite que o colecionador use o app no celular com conforto.

## What Changes

- Nova **tela inicial** (`/`) após o login com dois botões: "Pokédex PC" e "Pokédex Mobile".
- A galeria existente (fichário com binder) é movida para `/pc`.
- Nova rota `/mobile` com galeria otimizada para celular: scroll vertical contínuo, grid de 2 colunas fixas, filtros em painel colapsável e cards com tamanho touch-friendly.
- A tela de detalhes do Pokémon (`/pokemon/:id`) é reutilizada em ambos os modos — o botão "Voltar" retorna para a origem correta via `navigate(-1)`.

## Capabilities

### New Capabilities

- `home-screen`: Tela de seleção de modo (PC ou Mobile) exibida logo após o login.
- `mobile-gallery`: Galeria otimizada para mobile com scroll contínuo, grid de 2 colunas e filtros colapsáveis.

### Modified Capabilities

_(nenhuma — sem mudança nos requisitos existentes de autenticação ou dados)_

## Impact

- **Roteamento**: `/` passa a ser a `HomePage`; galeria PC movida para `/pc`; nova rota `/mobile`.
- **`App.jsx`**: adicionar rotas `/`, `/pc`, `/mobile`; ajustar guard.
- **`GalleryPage.jsx`**: nenhuma mudança no componente; apenas rota nova.
- **Novos arquivos**: `src/pages/HomePage.jsx`, `src/pages/MobileGalleryPage.jsx`.
- **Dependências**: nenhuma nova.
