# Proposal

## Why

O app hoje tem a Pokédex TCG (com fotos dos Pokémon) mas não permite que o usuário organize outros fichários de colecionáveis. Um colecionador pode ter fichários físicos de cartas avulsas, moedas, sleeves ou qualquer outro item e precisa de um lugar digital para espelhar essa organização página a página, com fotos e metadados de cada carta.

## What Changes

- Após o login, o usuário vai direto para a **tela de fichários** (em vez da galeria) — a Pokédex aparece sempre como fichário padrão, não removível
- O usuário pode criar **novos fichários** com nome, visibilidade (público/privado) e **formato configurável de grade** (`cols × rows`, padrão 3×3)
- Dentro de qualquer fichário o usuário **adiciona folhas** uma a uma; cada folha é uma grade de quadradinhos com proporção TCG (63:88)
- Clicando num quadradinho abre um **modal de edição** com: foto da carta (upload para Supabase Storage), coleção (texto livre), idioma (JA/PT-BR/KO/EN/Outro), raridade (Comum/Incomum/Rara/Holo/Ultra/Secret), e notas
- O **formato da grade** (cols × rows) é configurável por fichário a qualquer momento; alterar o formato remove todas as folhas existentes (confirmação obrigatória)
- **Mesclar espaços**: modo explícito — ativa via botão, seleciona slots adjacentes, confirma retângulo
- **Desmesclar**: modo explícito separado — ativa via botão, destaca slots mesclados em laranja, clica para desmesclar
- Fichários customizados são idênticos à Pokédex em funcionalidade, exceto sem imagens de Pokémon de fundo
- Navegação por folhas: **uma folha por vez**, com controles de paginação (◀ Anterior / Próxima ▶)
- A tela de fichários e toda a navegação propagam `?mode=pc|mobile` para manter o contexto de dispositivo
- **Galeria Pokédex** (PC e Mobile) não tem botão "Adicionar folha" — folhas extras foram removidas
- **Filtro de Coleção** na galeria: campo de texto livre com sugestões via `<datalist>` (em vez de `<select>`)

## Capabilities

### New Capabilities

- `collections/collection-manager`: Criação, listagem e gerenciamento de fichários customizados pelo usuário autenticado, com suporte a folhas, slots com metadados completos de carta e mesclagem de espaços
- `gallery/mobile-grid-controls`: Controle de colunas e linhas na galeria mobile, com escala automática dos cards para caber na tela

### Modified Capabilities

- `gallery/filter-panel`: Filtro de coleção alterado de `<select>` para texto livre com `<datalist>` de sugestões

## Impact

- **Supabase**: 2 novas tabelas — `ficharios` (com `cols`, `rows`, `is_public`) e `folhas` (`slots` JSONB com metadados: `occupied`, `colspan`, `rowspan`, `image_url`, `collection`, `language`, `rarity`, `notes`); bucket `slot-images` com RLS para upload por usuário
- **FichariosPage**: tela de fichários (Pokédex em destaque + lista de fichários do usuário), modo PC/Mobile via `?mode=`
- **Rotas novas**: `/ficharios`, `/ficharios/new`, `/ficharios/:id` (protegidas por `AuthGuard`)
- **FicharioDetailPage**: página completa com navegação por folhas, modal de edição de slot, formato configurável, merge/unmerge explícitos
- **NewFicharioPage**: criação com nome, visibilidade e formato de grade inicial com preview
- **FilterPanel**: filtro de coleção alterado para texto livre
- **GalleryPage / MobileGalleryPage**: removido botão "Adicionar folha"
- **Sem quebra**: exibição das cartas Pokémon com fotos não muda
