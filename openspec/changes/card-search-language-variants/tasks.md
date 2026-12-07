# Tasks

## 1. tcgdex.js — Suporte a múltiplos idiomas

- [ ] 1.1 Definir `SUPPORTED_LANGS = ['en', 'pt', 'ja', 'ko']` e substituir `mergeLanguages` por `collectVariants`, que retorna uma entrada `{ id, localId, lang, name, setName, total, image }` por `{cardId, lang}` sem fundir idiomas diferentes; verificar que para uma carta disponível em PT e EN o array retorna dois objetos distintos
- [ ] 1.2 Atualizar `findCardsByNumber` para chamar `getSets` e `/cards?localId=` para todos os `SUPPORTED_LANGS` em paralelo e passar os resultados para `collectVariants`; verificar que buscar `019` retorna entradas de múltiplos idiomas quando a carta existe em JA ou KO
- [ ] 1.3 Atualizar `findCardsByName` para chamar `/{lang}/cards?name=` para todos os `SUPPORTED_LANGS` em paralelo e usar `collectVariants`; verificar que buscar "Pikachu" retorna entradas separadas em EN, PT-BR, JA e KO (para os idiomas em que a TCGdex tem essa carta)
- [ ] 1.4 Atualizar `getCardDetails` com `LANG_MAP = { pt: 'PT_BR', en: 'EN', ja: 'JA', ko: 'KO' }` e fallback `'OTHER'`; remover a chamada extra ao endpoint `/en/cards/` que era usada só para enriquecer o nome em inglês; verificar que selecionar uma carta JA retorna `{ language: 'JA' }` e uma carta KO retorna `{ language: 'KO' }`

## 2. CardSearch.jsx — Badge de idioma e remoção de englishName

- [ ] 2.1 Adicionar badge de idioma em cada item da lista usando o campo `card.lang`; mapear visualmente: `pt → PT-BR`, `en → EN`, `ja → JA`, `ko → KO`; verificar que todos os itens exibem o badge correto
- [ ] 2.2 Remover o bloco que exibia `card.englishName` como segunda linha em itálico (não se aplica mais — cada entrada já exibe o nome no idioma nativo); verificar que a lista não mostra linha duplicada de nome em inglês

## 3. Verificação integrada

- [ ] 3.1 No navegador, buscar "Pikachu" e confirmar que a lista exibe entradas separadas com badges de idioma distintos; selecionar a variante japonesa e confirmar que o formulário de registro abre com `language` pré-preenchido como "Japonês"; selecionar a variante coreana e confirmar "Coreano"
- [ ] 3.2 No navegador, buscar um número (ex: `025`) e confirmar que variantes de idiomas diferentes do mesmo card aparecem como itens separados na lista

## Workflow follow-up

- Arquivar a change após revisão com `opsx archive`.
