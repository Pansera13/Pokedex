# camera/card-scan Specification

## Purpose
Permite ao usuário no celular apontar a câmera traseira para uma carta física, capturar um frame, extrair o número da carta via OCR e adicionar a carta identificada a um slot do fichário ativo.

## Requirements

### Requirement: Usuário pode abrir o scanner de câmera a partir do fichário
O sistema SHALL exibir um botão "Escanear carta" acessível no `MobileGalleryPage` e no `FicharioDetailPage` (mobile). Ao acionar, o sistema solicita permissão de câmera ao navegador e exibe o stream de vídeo da câmera traseira em tela cheia ou bottom-sheet.

#### Scenario: Botão de scan visível no mobile
- **WHEN** o usuário acessa o `MobileGalleryPage` ou o `FicharioDetailPage` em modo mobile
- **THEN** o botão "Escanear carta" está visível na interface

#### Scenario: Câmera traseira abre ao acionar scan
- **WHEN** o usuário clica em "Escanear carta"
- **THEN** o navegador solicita permissão de câmera (se ainda não concedida)
- **AND** o stream de vídeo da câmera traseira é exibido

#### Scenario: Permissão de câmera negada
- **WHEN** o usuário nega a permissão de câmera
- **THEN** o sistema exibe uma mensagem explicando que a câmera é necessária e fecha o scanner

### Requirement: Usuário captura um frame para leitura
O sistema SHALL exibir um botão de captura visível sobre o stream de vídeo. Ao acionar, o sistema congela o frame e inicia o processamento de OCR sobre a imagem capturada.

#### Scenario: Captura do frame
- **WHEN** o usuário pressiona o botão de captura
- **THEN** o stream de vídeo é pausado e o frame é exibido como imagem estática
- **AND** o sistema inicia o OCR sobre o frame

#### Scenario: Indicador de processamento
- **WHEN** o OCR está em andamento
- **THEN** o sistema exibe um indicador de carregamento ("Lendo carta…")

### Requirement: Sistema extrai número da carta via OCR e busca na TCGdex
O sistema SHALL aplicar OCR sobre o frame capturado para extrair o número da carta (formato `NNN/TTT` ou `NNN`), consultar a TCGdex com esse número e exibir os resultados para confirmação do usuário.

#### Scenario: Número extraído com sucesso
- **WHEN** o OCR identifica um padrão de número de carta no frame
- **THEN** o sistema busca na TCGdex com esse número e exibe a lista de resultados correspondentes

#### Scenario: OCR não encontra número reconhecível
- **WHEN** o OCR não identifica um padrão de número de carta no frame
- **THEN** o sistema exibe a mensagem "Número não identificado" e oferece a opção de tentar novamente ou digitar o número manualmente

#### Scenario: TCGdex não retorna resultados para o número extraído
- **WHEN** o número extraído não corresponde a nenhuma carta na TCGdex
- **THEN** o sistema exibe a mensagem "Carta não encontrada" e oferece tentar novamente

### Requirement: Usuário confirma a carta identificada e ela é adicionada ao fichário
O sistema SHALL exibir a lista de cartas candidatas (da TCGdex) e permitir que o usuário selecione uma. Após a seleção, os dados da carta (imagem, coleção, idioma, raridade, notas) são aplicados ao slot ativo do fichário corrente usando o mesmo mapeamento do `CardSearch` / `SlotModal`.

#### Scenario: Usuário seleciona a carta na lista de candidatos
- **WHEN** o usuário toca em uma carta da lista de resultados
- **THEN** o sistema preenche o slot ativo com os dados mapeados da TCGdex (imagem, coleção, idioma, raridade, notas)
- **AND** o scanner é fechado

#### Scenario: Usuário cancela após ver os candidatos
- **WHEN** o usuário cancela a seleção sem escolher nenhuma carta
- **THEN** o scanner é fechado sem modificar o fichário

#### Scenario: Dados preenchidos no slot seguem o mesmo mapeamento do CardSearch
- **WHEN** uma carta é adicionada via scan
- **THEN** os campos `image_url`, `collection`, `language`, `rarity` e `notes` seguem exatamente o mapeamento definido na spec `card-search` (TCGdex → CardForm)

### Requirement: Scanner funciona apenas em dispositivos com câmera disponível
O sistema SHALL exibir o botão "Escanear carta" somente quando a API `getUserMedia` está disponível no navegador. Em desktops ou navegadores sem suporte, o botão não é exibido.

#### Scenario: Dispositivo sem câmera ou sem suporte à API
- **WHEN** o usuário acessa a página em um dispositivo sem câmera ou sem `getUserMedia`
- **THEN** o botão "Escanear carta" NÃO é exibido
