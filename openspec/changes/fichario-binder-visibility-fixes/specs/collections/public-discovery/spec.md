# Spec Delta

## MODIFIED Requirements

### Requirement: Aba "Explorar" lista fichários públicos de todos os usuários
O sistema SHALL exibir uma aba "Explorar" na tela de fichários que lista todos os fichários com `is_public = true`, de qualquer usuário autenticado. Cada item exibe: nome do fichário, nome do dono e link para abrir. Fichários internos (nome iniciado literalmente com `__`, como `__pokedex_extra__`) não aparecem na lista.

#### Scenario: Usuário acessa aba Explorar sem filtros
- **WHEN** o usuário clica na aba "Explorar" em `/ficharios`
- **THEN** o sistema exibe a lista de fichários públicos de todos os usuários, ordenados por data de criação decrescente

#### Scenario: Lista vazia
- **WHEN** nenhum fichário público existe
- **THEN** o sistema exibe mensagem indicando que não há fichários públicos ainda

#### Scenario: Pokédex pública não aparece no Explorar
- **WHEN** outro usuário deixou a própria Pokédex pública
- **THEN** a aba Explorar não lista o fichário interno `__pokedex_extra__` dele; a Pokédex continua acessível pelo link compartilhado
