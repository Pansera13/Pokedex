# gallery/mobile-grid-controls Specification

## Purpose
Permite que o usuário configure o número de colunas e linhas na galeria mobile da Pokédex, com os cards escalando automaticamente para preencher a largura da tela sem overflow horizontal.

## Requirements

### Requirement: Galeria mobile expõe controle de colunas e linhas
A galeria mobile (`/mobile`) SHALL exibir controles de colunas e linhas, com o mesmo comportamento de persistência por usuário que a galeria PC já possui.

#### Scenario: Controles visíveis na galeria mobile
- **WHEN** o usuário acessa `/mobile`
- **THEN** o sistema exibe campos para configurar colunas e linhas, com os valores salvos do usuário como padrão

#### Scenario: Alteração persiste entre sessões
- **WHEN** o usuário altera o número de colunas ou linhas na galeria mobile
- **THEN** o novo valor é salvo nas configurações do usuário e é restaurado na próxima visita

### Requirement: Cards da galeria mobile escalam para caber na tela
A largura de cada card SHALL ser calculada automaticamente como `(largura disponível da tela − gaps) ÷ número de colunas`, garantindo que todos os cards caibam na tela sem scroll horizontal. A altura SHALL manter a proporção real da carta TCG (63 × 88 mm ≈ 1 : 1,397).

#### Scenario: Grade com 2 colunas
- **WHEN** o usuário configura 2 colunas
- **THEN** cada card ocupa metade da largura disponível e a proporção é mantida

#### Scenario: Grade com 4 colunas
- **WHEN** o usuário configura 4 colunas
- **THEN** cada card ocupa um quarto da largura disponível, ficando menor, e todos cabem na tela sem scroll horizontal

#### Scenario: Nenhum scroll horizontal em qualquer configuração válida
- **WHEN** o usuário define qualquer número de colunas dentro do limite permitido
- **THEN** a grade não ultrapassa a largura da viewport e não gera scroll horizontal

### Requirement: Configurações de mobile são independentes das de PC
As configurações de colunas e linhas da galeria mobile SHALL ser armazenadas separadamente das da galeria PC, sem interferência mútua.

#### Scenario: Alterar colunas no mobile não afeta o PC
- **WHEN** o usuário altera o número de colunas no mobile
- **THEN** o número de colunas na galeria PC permanece inalterado
