# Tasks

> Revisado em 2026-12-09: a implementação seguiu outro caminho do planejado originalmente.
> Em vez de listar cada idioma como item separado, a busca continua juntando PT e EN e,
> ao tocar num resultado, abre um seletor com os idiomas disponíveis daquela carta.

## 1. tcgdex.js — Variantes de idioma

- [x] 1.1 Definir `VARIANT_LANGS` (pt, en, ja, ko, fr, de, es, it) com sigla e bandeira
- [x] 1.2 Criar `fetchCardVariants(card)`, que consulta `/{lang}/cards/{id}` em paralelo e retorna só os idiomas em que a carta existe, usando a imagem de cada idioma
- [x] 1.3 Atualizar `getCardDetails` com `LANG_MAP = { pt: 'PT_BR', en: 'EN', ja: 'JA', ko: 'KO' }` e fallback `'OTHER'`; hoje todo idioma diferente de `pt` vira `EN`; verificar que escolher a versão JA preenche "Japonês" e KO preenche "Coreano"

## 2. Interface — Seletor de idioma

- [x] 2.1 `CardSearch.jsx`: tocar num resultado expande o item e mostra um botão por idioma disponível; tocar de novo recolhe
- [x] 2.2 `FicharioDetailPage.jsx` (SlotModal): mesmo seletor no "Buscar via TCGdex" de um espaço; escolher um idioma preenche os campos do espaço

## 3. Verificação integrada

- [ ] 3.1 No navegador, buscar "Pikachu", expandir um resultado e confirmar que aparecem só os idiomas existentes; escolher JA e confirmar "Japonês" no formulário (depende de 1.3)
- [ ] 3.2 No fichário, abrir um espaço, buscar uma carta, escolher um idioma e confirmar que a imagem e os campos daquele idioma são aplicados
