# Tasks

## 1. Visibilidade do fichário extra (GalleryPage e MobileGalleryPage)

- [x] 1.1 Em `initExtra` (GalleryPage e MobileGalleryPage), mudar `.select('id')` para `.select('id, is_public')` e adicionar state `extraIsPublic` populado com o valor lido do Supabase; verificar que o valor correto é exibido ao recarregar a página.
- [x] 1.2 Adicionar função `handleToggleExtraPublic` que faz `supabase.from('ficharios').update({ is_public: !extraIsPublic })` e atualiza o state local; verificar que a mudança persiste após reload.
- [x] 1.3 Adicionar botão público/privado (`🌐 Público` / `🔒 Privado`) no cabeçalho de `GalleryPage` (PC), visível apenas quando `extraFicharioId` está carregado; verificar estado visual correto nas duas condições.
- [x] 1.4 Adicionar botão público/privado no cabeçalho de `MobileGalleryPage` (mesma lógica); verificar comportamento idêntico ao PC.
- [x] 1.5 Exibir botão "Copiar link" (`/ficharios/:id`) somente quando `extraIsPublic = true` em ambas as páginas; verificar que ao clicar o link correto é copiado e que o botão desaparece quando o fichário está privado.

## 2. Dependência: Tesseract.js

- [x] 2.1 Executar `npm install tesseract.js` e verificar que o build (`npm run build`) termina sem erros.
- [x] 2.2 Confirmar que o import lazy (`import('tesseract.js')`) funciona no browser — criar um teste mínimo em `CameraScanner` que logueia a versão e verificar no console.

## 3. Componente CameraScanner

- [x] 3.1 Criar `src/components/CameraScanner.jsx` com props `onCardScanned(prefill)` e `onClose`; implementar abertura do stream de câmera traseira via `getUserMedia({ video: { facingMode: 'environment' } })`; verificar que o vídeo é exibido em tela cheia (overlay full-screen via portal).
- [x] 3.2 Adicionar guard: se `!navigator.mediaDevices?.getUserMedia` a prop `onClose` é chamada imediatamente com mensagem de erro; verificar comportamento em dev tools simulando ausência de câmera.
- [x] 3.3 Tratar permissão negada (`DOMException: NotAllowedError`): exibir mensagem "Permissão de câmera necessária" e botão para fechar; verificar no browser ao negar a permissão.
- [x] 3.4 Adicionar botão de captura sobre o stream; ao clicar, pausar o stream, desenhar o frame num `<canvas>` oculto e recortar o terço inferior (ROI onde fica o número da carta); verificar visualmente que o crop está correto exibindo o canvas temporariamente.
- [x] 3.5 Implementar OCR com Tesseract.js (lazy import) sobre o ROI; exibir indicador "Lendo carta…" durante o processamento; ao finalizar, extrair texto bruto e tentar `parseCardNumber(textoOCR)` com regex `\d{1,3}\/\d{1,3}` ou `\d{1,3}`; verificar no console o texto bruto e o número extraído.
- [x] 3.6 Se `parseCardNumber` retornar resultado: chamar `findCardsByNumber` e exibir lista de candidatos (miniatura + nome + coleção); verificar que a lista aparece corretamente com ≥1 resultado em teste com carta real ou mock.
- [x] 3.7 Se OCR não identificar número: exibir input pré-populado com o texto bruto para correção manual + botão "Buscar" que reutiliza a lógica de `CardSearch` (findCardsByName / findCardsByNumber); verificar que o fallback funciona digitando manualmente um número válido.
- [x] 3.8 Ao tocar em uma carta da lista de candidatos: chamar `getCardDetails(card)` e invocar `onCardScanned(details)`, depois fechar o scanner; verificar que o callback recebe os campos corretos (image_url, collection, language, rarity, notes).
- [x] 3.9 Adicionar botão "Cancelar" que para o stream e chama `onClose` sem invocar `onCardScanned`; verificar que a câmera é liberada (`stream.getTracks().forEach(t => t.stop())`).

## 4. Integração no MobileGalleryPage

- [x] 4.1 Adicionar state `showScanner` e botão "📷 Escanear" visível apenas quando `'mediaDevices' in navigator`, ao lado do botão "Buscar carta" flutuante; verificar que o botão não aparece em desktop (simular via DevTools User Agent).
- [x] 4.2 Ao `onCardScanned(prefill)`: se `prefill.pokemonId` existe, navegar para `/pokemon/:id` com state `{ prefill }` (mesmo fluxo do `CardSearch`); verificar que o formulário de carta abre pré-preenchido na PokemonDetailPage.

## 5. Integração no FicharioDetailPage (mobile)

- [x] 5.1 No `SlotModal`, ao lado do botão "🔎 Buscar carta via TCGdex", adicionar botão "📷 Câmera" visível apenas quando `getUserMedia` disponível; verificar que o botão não aparece em desktop.
- [x] 5.2 Ao acionar o botão de câmera: abrir `CameraScanner` via portal; ao `onCardScanned(details)`: fechar o scanner e aplicar os campos (imageUrl, collection, language, rarity, notes) ao state do `SlotModal` usando a mesma lógica de `applyCard` já existente; verificar que os campos são preenchidos corretamente no formulário.

## 6. Verificação de integração

- [ ] 6.1 Fluxo completo (mobile real ou DevTools): abrir MobileGalleryPage → botão Escanear visível → câmera abre → capturar frame de carta → OCR extrai número → lista de candidatos aparece → selecionar carta → formulário da PokemonDetailPage abre pré-preenchido.
- [ ] 6.2 Fluxo completo fichário: abrir FicharioDetailPage → abrir slot → Câmera → scan → campos do SlotModal preenchidos → salvar → slot mostra a imagem da carta.
- [ ] 6.3 Fluxo de visibilidade: GalleryPage → botão Privado → clicar → vira Público → link de compartilhamento aparece → clicar link → copia URL → abrir em aba anônima → fichário visível em modo leitura.

## Workflow follow-up

- Arquivar a mudança após validação em dispositivo móvel real.
