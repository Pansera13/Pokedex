# mobile-gallery Specification

## Purpose
Galeria da Pokédex otimizada para dispositivos móveis: scroll vertical contínuo, grid de 2 colunas, filtros colapsáveis e cards com área de toque adequada.

## Requirements

### Requirement: Galeria mobile exibe todos os Pokémon em scroll vertical
O sistema SHALL exibir os Pokémon em uma grade de 2 colunas com scroll vertical contínuo, sem paginação.

#### Scenario: Carregamento inicial
- **WHEN** o usuário acessa `/mobile`
- **THEN** o sistema exibe a galeria com todos os 1025 Pokémon em grid de 2 colunas com scroll vertical

#### Scenario: Scroll contínuo
- **WHEN** o usuário rola a página para baixo
- **THEN** todos os cards continuam visíveis sem necessidade de paginar ou clicar em "próxima"

### Requirement: Filtros da galeria mobile são colapsáveis
O sistema SHALL apresentar os filtros em um painel que pode ser aberto e fechado pelo usuário para economizar espaço na tela.

#### Scenario: Painel fechado por padrão
- **WHEN** o usuário abre a galeria mobile
- **THEN** o painel de filtros está recolhido e os cards ocupam toda a largura disponível

#### Scenario: Abrir painel de filtros
- **WHEN** o usuário toca no botão de filtros
- **THEN** o painel de filtros se expande mostrando todos os controles (número, região, coleção, status)

#### Scenario: Fechar painel de filtros
- **WHEN** o usuário toca novamente no botão de filtros com o painel aberto
- **THEN** o painel recolhe e os cards voltam a ocupar toda a largura

### Requirement: Cards da galeria mobile são touch-friendly
O sistema SHALL exibir cada card com tamanho mínimo que permita toque preciso, mostrando a imagem do Pokémon e o indicador de carta registrada.

#### Scenario: Card com carta registrada
- **WHEN** um Pokémon tem carta registrada
- **THEN** o card exibe o badge verde de confirmação sobre a imagem

#### Scenario: Toque em card navega para detalhes
- **WHEN** o usuário toca em um card
- **THEN** o sistema navega para `/pokemon/:id` com os detalhes daquele Pokémon

### Requirement: Galeria mobile preserva filtros na URL
O sistema SHALL persistir os filtros ativos nos search params da URL na galeria mobile.

#### Scenario: Filtros preservados ao navegar de volta
- **WHEN** o usuário aplica filtros, navega para detalhes e volta
- **THEN** os filtros anteriores são restaurados automaticamente
