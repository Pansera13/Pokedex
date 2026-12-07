# Proposal

## Why

O fichário extra da Pokédex (`__pokedex_extra__`) fica permanentemente privado, impedindo o usuário de compartilhar suas folhas extras da galeria principal — inconsistência em relação aos fichários customizados, que já suportam visibilidade pública. Além disso, registrar cartas no celular exige digitar o número manualmente; apontar a câmera para a carta física seria muito mais rápido e eliminaria erros de digitação.

## What Changes

- O fichário extra da Pokédex (`__pokedex_extra__`) passa a ter um botão público/privado no cabeçalho do `GalleryPage` e do `MobileGalleryPage`, persiste a visibilidade no Supabase e pode ser compartilhado via link.
- Nova rota/modal de leitura de carta por câmera (`/scan` ou bottom-sheet, disponível apenas mobile): abre a câmera traseira, captura um frame ao toque do usuário, executa OCR no número da carta (canto inferior), busca na TCGdex e apresenta os resultados para confirmação — ao confirmar, o slot ativo do fichário corrente é preenchido com os dados da carta.
- Dependência nova: **Tesseract.js** (OCR browser-side, sem API externa) + **getUserMedia** nativo para acesso à câmera.

## Capabilities

### New Capabilities

- `camera/card-scan`: Leitura de carta física por câmera no celular — captura frame, extrai número via OCR, busca na TCGdex, preenche slot do fichário ativo.

### Modified Capabilities

- `collections/collection-manager`: Pokédex extra (`__pokedex_extra__`) passa a suportar visibilidade pública/privada (antes ficava sempre privado; a restrição "não pode ser renomeada nem excluída" se mantém).

## Impact

- `GalleryPage.jsx`, `MobileGalleryPage.jsx`: adicionar botão público/privado e lógica de `handleTogglePublic` para o fichário oculto.
- `FichariosPage.jsx`: filtro `.not('name', 'like', '__%')` já impede o fichário extra de aparecer na lista — sem mudança.
- Nova página/componente `CameraScanPage.jsx` ou `CameraScanner.jsx`.
- `package.json`: nova dependência `tesseract.js`.
- `App.jsx`: nova rota protegida `/scan` (ou integração como modal dentro de MobileGalleryPage / FicharioDetailPage).
- Supabase Storage: nenhuma mudança — a câmera não faz upload, apenas preenche campos do slot.
