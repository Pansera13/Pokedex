# Spec Delta

## MODIFIED Requirements

### Requirement: Exibição dos resultados da busca
O sistema SHALL exibir os resultados em lista com imagem em miniatura, nome (PT-BR e inglês quando diferentes), número/total e nome da coleção; o trecho que combina com a busca é destacado em vermelho; a lista é limitada a 150 itens. Ao tocar em um resultado, o item se expande mostrando os idiomas em que aquela carta existe na TCGdex.

#### Scenario: Resultado com imagem
- **WHEN** a carta retornada pela TCGdex possui imagem
- **THEN** a miniatura da carta é exibida na lista de resultados

#### Scenario: Resultado sem imagem
- **WHEN** a carta retornada não possui imagem
- **THEN** o sistema exibe um placeholder "sem imagem" no lugar da miniatura

#### Scenario: Expandir resultado mostra idiomas disponíveis
- **WHEN** o usuário toca em um resultado da lista
- **THEN** o item se expande e exibe um botão por idioma disponível para aquela carta (entre PT-BR, EN, JA, KO, FR, DE, ES e IT), cada um com bandeira e sigla
- **AND** idiomas em que a carta não existe na TCGdex não aparecem

#### Scenario: Recolher resultado
- **WHEN** o usuário toca novamente em um resultado já expandido
- **THEN** a lista de idiomas daquele item é recolhida

### Requirement: Seleção de carta e navegação com prefill
O sistema SHALL, ao escolher um idioma de uma carta expandida, buscar os detalhes completos daquela versão na TCGdex, identificar o Pokemon pelo `dexId`, e navegar para `/pokemon/:id` passando os dados de prefill via `location.state`. A imagem usada é a da versão no idioma escolhido.

#### Scenario: Carta de Pokemon selecionada
- **WHEN** o usuário escolhe um idioma de uma carta cujo `dexId` é identificado na TCGdex
- **THEN** o sistema fecha o modal e navega para a tela de detalhes do Pokemon com o formulário pré-preenchido com a imagem daquele idioma

#### Scenario: Carta não é de Pokemon
- **WHEN** a carta selecionada não possui `dexId` (ex: carta de treinador)
- **THEN** o sistema exibe aviso no modal informando que a carta não é de Pokemon e não navega

#### Scenario: Mesmo seletor ao preencher espaço de fichário
- **WHEN** o usuário busca uma carta pelo "Buscar via TCGdex" de um espaço de fichário e escolhe um idioma
- **THEN** os campos do espaço (imagem, coleção, idioma, raridade e notas) são preenchidos com os dados daquela versão, sem sair do fichário

### Requirement: Dados de prefill mapeados do TCGdex
O sistema SHALL mapear os seguintes campos da resposta TCGdex para o formato do CardForm:

| Campo CardForm | Fonte TCGdex |
|---|---|
| `image_url` | URL da imagem em alta qualidade (`/high.webp`) da versão escolhida |
| `collection` | Nome da coleção (`set.name`) |
| `rarity` | Raridade mapeada para os valores internos (veja abaixo) |
| `language` | Idioma da versão escolhida, mapeado conforme tabela abaixo |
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

#### Scenario: Dados preenchidos automaticamente
- **WHEN** o usuário escolhe um idioma de uma carta na busca
- **THEN** o formulário de registro abre com imagem, coleção, raridade, idioma e notas já preenchidos com os dados obtidos da TCGdex

#### Scenario: Carta japonesa selecionada
- **WHEN** o usuário escolhe a versão japonesa de uma carta
- **THEN** o formulário abre com o campo `language` pré-preenchido como "Japonês" (JA)

#### Scenario: Carta coreana selecionada
- **WHEN** o usuário escolhe a versão coreana de uma carta
- **THEN** o formulário abre com o campo `language` pré-preenchido como "Coreano" (KO)

#### Scenario: Carta em idioma sem mapeamento direto
- **WHEN** o usuário escolhe a versão em francês, alemão, italiano ou espanhol
- **THEN** o formulário abre com o campo `language` pré-preenchido como "Outro" (OTHER)
