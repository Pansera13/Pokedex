# Design

## Context

Ver `proposal.md` para motivação. A lib `src/lib/tcgdex.js` atualmente consulta apenas `pt` e `en` e funde as duas versões em um único objeto por `cardId` via `mergeLanguages`. O componente `CardSearch.jsx` exibe um resultado por carta, sem indicação de idioma. O `getCardDetails` só conhece `pt` → `PT_BR` e qualquer outro → `EN`.

## Goals / Non-Goals

**Goals:**
- Consultar `en`, `pt`, `ja`, `ko` em paralelo (os quatro idiomas com mapeamento direto no CardForm)
- Exibir cada `{cardId, lang}` como item separado na lista de resultados, com badge de idioma
- Mapear `ja` → `JA` e `ko` → `KO` no prefill

**Non-Goals:**
- Consultar idiomas europeus (fr, de, it, es) — mapeiam para `OTHER` e raramente são usados pelo público-alvo
- Nenhuma mudança em banco, storage ou roteamento
- Nenhuma mudança no `CardForm` (os valores `JA` e `KO` já existem)

## Decisions

### 1. Idiomas consultados: somente os 4 com mapeamento direto no CardForm

Consultar `en`, `pt`, `ja`, `ko`. Alternativa descartada: todos os 8 idiomas TCGdex (+ fr, de, it, es) — esses quatro mapeiam para `OTHER` e triplicariam as chamadas sem benefício prático. Se necessário no futuro, basta adicionar entradas à lista.

### 2. Sem fusão por idioma — cada `{cardId, lang}` é uma entrada separada

Substituir `mergeLanguages` por `collectVariants` que retorna um array onde cada elemento é `{ id, localId, lang, name, setName, total, image }`. O mesmo `cardId` aparece até 4 vezes (uma por idioma em que existe). Alternativa descartada: manter a fusão e adicionar um picker de idioma dentro de cada item — mais complexo de renderizar e interagir.

### 3. Estrutura do objeto resultado ampliada

O objeto resultado passa a ter `lang` explícito para todos os idiomas consultados. `getCardDetails` usa um `LANG_MAP = { pt: 'PT_BR', en: 'EN', ja: 'JA', ko: 'KO' }` com fallback `OTHER`. O campo `englishName` é removido do resultado principal — não faz sentido com múltiplas línguas; a busca por nome em cada idioma já retorna o nome nativo.

### 4. Cache de sets por idioma reutilizado

`getSets(lang)` já suporta qualquer lang via argumento. Nenhuma mudança estrutural — basta adicionar `getSets('ja')` e `getSets('ko')` ao pool de chamadas paralelas.

### 5. Badge de idioma no CardSearch

Cada item da lista exibe um badge pequeno (ex: `PT-BR`, `EN`, `JA`, `KO`) alinhado ao nome da coleção. Labels mapeados: `pt → PT-BR`, `en → EN`, `ja → JA`, `ko → KO`.

## Risks / Trade-offs

- **Volume de resultados**: uma carta disponível em 4 idiomas gera 4 entradas. Com o limite de 150 itens e debounce de 400 ms isso é aceitável, mas buscas genéricas curtas podem encher a lista mais rapidamente → usuário deve digitar mais caracteres para refinar.
- **Mais chamadas de API**: 4× por busca (era 2×). São todas em paralelo e os sets ficam em cache; impacto de latência é pequeno mas existente em redes lentas.
- **TCGdex pode não ter cobertura completa para JA/KO**: cartas mais antigas podem não existir nesses idiomas na base TCGdex — resultado esperado: simplesmente não aparecem na lista.

## Migration Plan

1. Atualizar `tcgdex.js`: substituir `mergeLanguages` por `collectVariants`, expandir `findCardsByNumber` e `findCardsByName` para os 4 idiomas, atualizar `getCardDetails` com `LANG_MAP`
2. Atualizar `CardSearch.jsx`: exibir badge de idioma em cada item, remover lógica de `englishName` que não se aplica mais
3. Sem migration de banco ou storage

## Open Questions

Nenhuma questão em aberto.
