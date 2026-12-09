# collection-filters Specification

## Purpose
Fornece um painel de filtros que permite ao usuário localizar Pokemon na galeria por número da Pokédex, região, coleção e status de registro, podendo combinar múltiplos critérios simultaneamente.

## Requirements

### Requirement: Filtro por número da Pokédex
O sistema SHALL permitir filtrar Pokemon por um número ou intervalo de números da Pokédex.

#### Scenario: Filtro por número único
- **WHEN** o usuário informa um número da Pokédex e aplica o filtro
- **THEN** a galeria exibe apenas o Pokemon correspondente a esse número

#### Scenario: Filtro por intervalo
- **WHEN** o usuário informa um intervalo (ex: 1–151) e aplica o filtro
- **THEN** a galeria exibe apenas os Pokemon cujos números estão dentro do intervalo

### Requirement: Filtro por região
O sistema SHALL permitir filtrar Pokemon pela região da Pokédex a que pertencem (Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar, Paldea e outras regiões canon).

#### Scenario: Seleção de uma região
- **WHEN** o usuário seleciona uma região e aplica o filtro
- **THEN** a galeria exibe apenas os Pokemon nativos daquela região

### Requirement: Filtro por coleção
O sistema SHALL permitir filtrar Pokemon cujas cartas estejam associadas a uma coleção específica registrada pelo usuário.

#### Scenario: Filtro por coleção existente
- **WHEN** o usuário seleciona uma coleção na lista e aplica o filtro
- **THEN** a galeria exibe apenas os Pokemon com cartas pertencentes à coleção selecionada

### Requirement: Filtro por status de registro
O sistema SHALL permitir filtrar Pokemon por status: apenas com carta registrada, apenas sem carta registrada, ou ambos (padrão).

#### Scenario: Exibir somente registrados
- **WHEN** o usuário seleciona "Com carta" e aplica o filtro
- **THEN** a galeria exibe apenas Pokemon que possuem carta registrada

#### Scenario: Exibir somente não registrados
- **WHEN** o usuário seleciona "Sem carta" e aplica o filtro
- **THEN** a galeria exibe apenas Pokemon que não possuem carta registrada

### Requirement: Combinação de filtros
O sistema SHALL aplicar múltiplos filtros simultaneamente com lógica AND (interseção).

#### Scenario: Filtros combinados
- **WHEN** o usuário ativa mais de um filtro simultaneamente
- **THEN** a galeria exibe apenas Pokemon que satisfazem todos os critérios ativos

### Requirement: Limpeza de filtros
O sistema SHALL prover um controle para remover todos os filtros ativos de uma só vez.

#### Scenario: Limpar todos os filtros
- **WHEN** o usuário aciona "Limpar filtros"
- **THEN** todos os filtros são removidos e a galeria retorna à exibição completa dos 1025 Pokemon
