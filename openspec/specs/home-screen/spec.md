# home-screen Specification

## Purpose
Tela exibida logo após o login que permite ao usuário escolher entre a versão PC (fichário) e a versão Mobile da Pokédex.

## Requirements

### Requirement: Usuário vê a tela de seleção de modo após autenticar
O sistema SHALL exibir uma tela com dois botões de navegação — "Pokédex PC" e "Pokédex Mobile" — como destino padrão após o login bem-sucedido.

#### Scenario: Redirecionamento pós-login
- **WHEN** um usuário se autentica com sucesso
- **THEN** o sistema exibe a tela inicial com os dois botões de modo

#### Scenario: Acesso direto à rota raiz
- **WHEN** um usuário autenticado navega para `/`
- **THEN** o sistema exibe a tela inicial de seleção de modo

### Requirement: Botão PC navega para a galeria desktop
O sistema SHALL navegar para `/pc` ao clicar no botão "Pokédex PC".

#### Scenario: Clique em PC
- **WHEN** o usuário clica em "Pokédex PC"
- **THEN** o sistema navega para a galeria no formato fichário em `/pc`

### Requirement: Botão Mobile navega para a galeria mobile
O sistema SHALL navegar para `/mobile` ao clicar no botão "Pokédex Mobile".

#### Scenario: Clique em Mobile
- **WHEN** o usuário clica em "Pokédex Mobile"
- **THEN** o sistema navega para a galeria otimizada para celular em `/mobile`
