# Design

## Context

Ver `proposal.md → Why` para motivação.

**Estado atual:**
- `GalleryPage.jsx` e `MobileGalleryPage.jsx` carregam/criam o fichário oculto `__pokedex_extra__` via Supabase no mount. O `is_public` fica fixo em `false` (valor do insert) e nunca é exibido nem alterado na UI.
- `initExtra` retorna o `fich.id` em `extraFicharioId` mas não expõe `is_public`.
- `CardSearch` e `SlotModal` já possuem integração com TCGdex para identificar e preencher cartas via número/nome. O mapeamento TCGdex→slot está estável em `src/lib/tcgdex.js`.
- `getUserMedia` é a API nativa do browser para acesso à câmera; não há nenhuma lib de câmera instalada.

## Goals / Non-Goals

**Goals:**
- Expor toggle público/privado para `__pokedex_extra__` em ambos os gallery pages
- Novo componente `CameraScanner` que encapsula stream de câmera, captura de frame e OCR
- Reutilizar o mapeamento TCGdex→slot já existente em `tcgdex.js`
- Botão "Escanear carta" oculto automaticamente em dispositivos sem `getUserMedia`

**Non-Goals:**
- Upload da foto capturada para o Supabase Storage
- Reconhecimento de imagem por IA (apenas OCR de texto)
- Suporte a câmera no desktop
- Histórico de scans

## Decisions

### 1. OCR: Tesseract.js via CDN / npm

**Decisão:** `tesseract.js` (npm) com worker em thread separada.

**Alternativas:**
- Google Vision API: paga, latência de rede, requer chave
- `@tesseract.js` via CDN lazy: evitaria bundle size, mas CDN é ponto de falha
- Nativo (nenhum OCR): exigiria digitação manual, não resolve o problema

**Rationale:** Tesseract.js é gratuito, funciona offline (após download do modelo), é client-side. O modelo de linguagem pode ser restrito a dígitos + `/` para reduzir download e aumentar precisão. Bundle adicionado ≈ 1–2 MB (lazy import).

**Precisão:** OCR de números impressos em cartas TCG é simples — fontes sem serifa, contraste alto. Pré-processar o frame para escala de cinza + alto contraste melhora precisão. Área de interesse (ROI) é o terço inferior da imagem (onde fica o número da carta).

### 2. Integração do CameraScanner

**Decisão:** Componente `CameraScanner` como overlay full-screen (portal), chamado de `MobileGalleryPage` e de `FicharioDetailPage` (mobile). Recebe um callback `onCardScanned(prefill)` que o pai usa para preencher o slot ativo.

**Alternativas:**
- Nova rota `/scan`: separaria bem as responsabilidades, mas perderia o contexto do fichário ativo
- Modal bottom-sheet: mais suave no mobile, mas o stream de câmera precisa de tela ampla para enquadrar a carta

**Rationale:** Overlay full-screen (igual ao `CardSearch`) mantém contexto sem navegação e garante área de câmera maximizada.

### 3. Fluxo pós-captura

```
frame capturado
  → pré-processamento (escala de cinza, crop ROI inferior)
  → Tesseract.js (modo dígitos + /)
  → parseCardNumber(textoOCR)
  → se detectado: findCardsByNumber → lista de candidatos
  → se não detectado: campo manual para digitar número/nome
  → usuário seleciona carta → getCardDetails → callback onCardScanned
```

**Fallback manual:** Se o OCR falhar, o componente exibe um input de texto pré-populado com o texto bruto extraído, permitindo que o usuário corrija e busque. Reutiliza exatamente a lógica de `CardSearch`.

### 4. Visibilidade do `__pokedex_extra__`

**Decisão:** Adicionar `extraIsPublic` ao state de `GalleryPage`/`MobileGalleryPage`, populado no `initExtra` via `.select('id, is_public')`. Toggle chama `supabase.from('ficharios').update({ is_public: next })` e atualiza state local.

**Sem mudança de schema:** A coluna `is_public` já existe na tabela `ficharios`.

## Risks / Trade-offs

| Risco | Mitigação |
|---|---|
| Tesseract.js aumenta bundle em ~1–2 MB | Lazy import (`import()`); modelo carregado só ao abrir o scanner |
| Precisão OCR em iluminação ruim | Instrução visual na UI: "Segure próximo à luz e alinhado"; botão de nova tentativa |
| `getUserMedia` bloqueado em contexto HTTP (não HTTPS) | App já usa HTTPS em produção (Supabase + Vite); alertar em dev se protocolo for HTTP |
| OCR extrai número de outra parte da carta | Crop restrito ao terço inferior + regex `\d{1,3}\/\d{1,3}` para validar antes de buscar |

## Migration Plan

1. `npm install tesseract.js` — sem breaking changes
2. Deploy normal — `__pokedex_extra__` já existe no Supabase com `is_public = false`; ao carregar, a UI lerá o valor real e exibirá o botão
3. Rollback: remover os novos componentes e o botão do header; `is_public` volta a ser ignorado

## Open Questions

- O modelo OCR do Tesseract deve ser `eng` (geral) ou `osd` + apenas dígitos? Testar precisão nos dois modos antes de fixar no código.
