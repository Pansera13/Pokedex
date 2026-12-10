# Spec Delta

## MODIFIED Requirements

### Requirement: Aba "Explorar" lista fichários públicos de todos os usuários
O sistema SHALL exibir uma aba "Explorar" na tela de fichários que lista todos os fichários com `is_public = true`, de qualquer usuário autenticado. Cada item exibe: nome do fichário, nome do dono e link para abrir. Fichários internos (nome iniciado literalmente com `__`, como `__pokedex_extra__`) não aparecem na lista, com exceção da área de Excesso pública, que aparece com o nome "Excesso de cartas".

#### Scenario: Usuário acessa aba Explorar sem filtros
- **WHEN** o usuário clica na aba "Explorar" em `/ficharios`
- **THEN** o sistema exibe a lista de fichários públicos de todos os usuários, ordenados por data de criação decrescente

#### Scenario: Lista vazia
- **WHEN** nenhum fichário público existe
- **THEN** o sistema exibe mensagem indicando que não há fichários públicos ainda

#### Scenario: Pokédex pública não aparece no Explorar
- **WHEN** outro usuário deixou a própria Pokédex pública
- **THEN** a aba Explorar não lista o fichário interno `__pokedex_extra__` dele; a Pokédex continua acessível pelo link compartilhado

#### Scenario: Excesso público aparece no Explorar
- **WHEN** outro usuário deixou o próprio Excesso público
- **THEN** a aba Explorar lista um item "Excesso de cartas" com o nome do dono e o link para abrir

#### Scenario: Excesso privado não aparece no Explorar
- **WHEN** o Excesso de um usuário está privado
- **THEN** ele não aparece na aba Explorar
