# Spec Delta

## ADDED Requirements

### Requirement: Pokédex é exibida como fichário de duas páginas
A galeria da Pokédex SHALL ser exibida com aparência de fichário físico (capa, folhas e bolsos). O formato colunas × linhas configurado pelo usuário vale para cada página. No PC, cada visualização mostra duas páginas lado a lado; no celular, uma página.

#### Scenario: Duas páginas por visualização no PC
- **WHEN** o usuário usa 4 colunas × 3 linhas na Pokédex PC
- **THEN** a página da esquerda mostra 12 Pokémon, a da direita os 12 seguintes, e a navegação avança 24 Pokémon por vez

#### Scenario: Página incompleta
- **WHEN** a última página tem menos Pokémon que o formato comporta
- **THEN** os espaços restantes aparecem como bolsos vazios

#### Scenario: Cartas se ajustam ao espaço disponível
- **WHEN** o usuário aumenta colunas ou linhas na Pokédex PC
- **THEN** as cartas diminuem para as duas páginas caberem na área disponível, sem passar do tamanho real de uma carta

#### Scenario: Uma página no celular
- **WHEN** o usuário abre a Pokédex no modo celular
- **THEN** uma página é exibida por vez, com a largura das cartas ajustada à tela
