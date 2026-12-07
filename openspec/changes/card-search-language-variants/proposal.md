# Proposal

## Why

A busca de cartas atual consulta apenas PT-BR e inglês, fundindo as duas versões em um único resultado por carta. Usuários que possuem cartas japonesas, coreanas ou de outros idiomas não conseguem encontrá-las nem pré-preencher o formulário com o idioma correto.

## What Changes

- A lib `tcgdex.js` passa a consultar todos os idiomas suportados pela TCGdex (japonês, coreano, francês, alemão, italiano, espanhol, além de PT e EN)
- Cada combinação carta + idioma aparece como uma entrada separada nos resultados, com um badge indicando o idioma
- O campo `language` do prefill é mapeado corretamente para todos os idiomas suportados pelo CardForm (`JA`, `PT_BR`, `KO`, `EN`, `OTHER`)
- A busca por nome inclui os nomes em todos os idiomas consultados (não só PT e EN)

## Capabilities

### New Capabilities

<!-- Nenhuma — apenas ampliação de comportamento existente -->

### Modified Capabilities

- `card-search`: A busca passa a retornar variantes de todos os idiomas suportados; cada variante é exibida separadamente com badge de idioma; o mapeamento de idioma no prefill cobre JA, KO e outros além de PT e EN

## Impact

- `src/lib/tcgdex.js`: novas chamadas à API para idiomas adicionais; `mergeLanguages` é substituída por lógica que preserva variantes por idioma; `getCardDetails` mapeia mais códigos de idioma
- `src/components/CardSearch.jsx`: exibição de badge de idioma em cada resultado; ajuste no limite/paginação se o volume de resultados aumentar significativamente
- Sem alterações em banco, storage ou roteamento
