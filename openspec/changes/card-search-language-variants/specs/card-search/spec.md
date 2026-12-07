# Spec Delta

## MODIFIED Requirements

### Requirement: Modal de busca por nome de carta
O sistema SHALL abrir um modal com campo de texto quando o usuário aciona o botão de busca; ao digitar ao menos 2 caracteres, o sistema busca cartas cujo nome (em qualquer idioma suportado pela TCGdex) contenha o texto, com debounce de 400 ms.

#### Scenario: Busca por nome em idioma nativo
- **WHEN** o usuário digita ao menos 2 caracteres no campo de busca
- **THEN** o sistema consulta a TCGdex após 400 ms e exibe todas as variantes de idioma encontradas para aquele nome

#### Scenario: Resultados em múltiplos idiomas
- **WHEN** uma carta existe em PT-BR, inglês e japonês
- **THEN** o resultado exibe uma entrada separada para cada idioma; o trecho que coincide com o texto digitado é destacado em vermelho

### Requirement: Modal de busca por número de carta
O sistema SHALL interpretar o texto digitado como número de carta quando o formato for apenas dígitos (ex: `019`) ou número com total (ex: `019/114`), consultando todos os idiomas suportados.

#### Scenario: Busca por número simples
- **WHEN** o usuário digita somente dígitos (ex: `19`)
- **THEN** o sistema busca cartas com aquele localId em todos os idiomas E coleções cujo total de cartas é esse número

#### Scenario: Busca por número com total
- **WHEN** o usuário digita `19/114`
- **THEN** o sistema busca cartas com localId 19, em todos os idiomas, pertencentes a coleções com 114 cartas no total

### Requirement: Exibição dos resultados da busca
O sistema SHALL exibir os resultados em lista onde cada item representa uma variante de idioma de uma carta, com imagem em miniatura, nome, número/total, nome da coleção e um badge indicando o idioma; a lista é limitada a 150 itens.

#### Scenario: Resultado com badge de idioma
- **WHEN** os resultados são exibidos
- **THEN** cada item mostra um badge visível indicando o idioma da variante (ex: PT-BR, EN, JA, KO)

#### Scenario: Mesma carta em idiomas diferentes gera entradas separadas
- **WHEN** a busca retorna uma carta disponível em PT-BR e em japonês
- **THEN** o sistema exibe dois itens distintos na lista, um para cada idioma

#### Scenario: Resultado com imagem
- **WHEN** a carta retornada pela TCGdex possui imagem
- **THEN** a miniatura da carta é exibida na lista de resultados

#### Scenario: Resultado sem imagem
- **WHEN** a carta retornada não possui imagem
- **THEN** o sistema exibe um placeholder "sem imagem" no lugar da miniatura

### Requirement: Dados de prefill mapeados do TCGdex
O sistema SHALL mapear os seguintes campos da resposta TCGdex para o formato do CardForm:

| Campo CardForm | Fonte TCGdex |
|---|---|
| `image_url` | URL da imagem em alta qualidade (`/high.webp`) |
| `collection` | Nome da coleção (`set.name`) |
| `rarity` | Raridade mapeada para os valores internos (veja abaixo) |
| `language` | Código mapeado conforme tabela abaixo |
| `notes` | Número da carta no formato `localId/total` |

Mapeamento de idioma TCGdex → CardForm:

| Código TCGdex | Valor CardForm |
|---|---|
| `pt` | `PT_BR` |
| `en` | `EN` |
| `ja` | `JA` |
| `ko` | `KO` |
| `fr`, `de`, `it`, `es`, outros | `OTHER` |

Mapeamento de raridade (ordem de prioridade, case-insensitive):
- `SECRET_RARE`: contém "secret", "hyper", "special illustration", "gold", "secreta", "hiper" ou "ilustração especial"
- `ULTRA_RARE`: contém "ultra", "double", "illustration", "ace", "shiny", "radiant", "amazing", "ilustração", "dupla" ou "brilhante"
- `HOLO_RARE`: contém "holo"
- `UNCOMMON`: contém "uncommon" ou "incomum"
- `COMMON`: contém "common" ou "comum"
- `RARE`: contém "rare" ou "rara"
- Sem mapeamento: campo fica vazio

#### Scenario: Carta japonesa selecionada
- **WHEN** o usuário seleciona uma variante japonesa nos resultados
- **THEN** o formulário abre com o campo `language` pré-preenchido como "Japonês" (JA)

#### Scenario: Carta coreana selecionada
- **WHEN** o usuário seleciona uma variante coreana nos resultados
- **THEN** o formulário abre com o campo `language` pré-preenchido como "Coreano" (KO)

#### Scenario: Carta em idioma sem mapeamento direto
- **WHEN** o usuário seleciona uma variante em francês, alemão, italiano ou espanhol
- **THEN** o formulário abre com o campo `language` pré-preenchido como "Outros" (OTHER)
