## ADDED Requirements

### Requirement: Filtros da Pokédex
As galerias SHALL aplicar os mesmos filtros pela URL e voltar à primeira página ao mudar qualquer critério.

#### Scenario: Dois tipos
- **WHEN** a busca parcial por nome é combinada com tipo secundário e geração
- **THEN** aparecem apenas os Pokémon que satisfazem os três critérios

#### Scenario: Várias cartas
- **WHEN** coleção, idioma ou raridade estão ativos
- **THEN** uma mesma carta do usuário precisa atender a todos os filtros de carta e a imagem exibida deve corresponder a ela
