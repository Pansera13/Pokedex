# collections/public-discovery Specification

## Purpose
Permite que usuários descubram e compartilhem fichários públicos — via link direto ou através de uma aba de exploração com busca por nome de usuário e nome de fichário.

## Requirements

### Requirement: Usuário pode copiar o link de um fichário público
O sistema SHALL exibir um botão "Copiar link" em fichários públicos, visível tanto para o dono quanto para visitantes. Ao clicar, o link direto para o fichário (`/ficharios/:id`) é copiado para a área de transferência e uma confirmação visual é exibida brevemente.

#### Scenario: Dono copia link do próprio fichário público
- **WHEN** o dono de um fichário público acessa a página de detalhe
- **THEN** o botão "Copiar link" está visível no cabeçalho

#### Scenario: Visitante copia link de fichário público alheio
- **WHEN** um usuário autenticado acessa um fichário público de outro usuário
- **THEN** o botão "Copiar link" está visível no cabeçalho em modo somente leitura

#### Scenario: Feedback após copiar
- **WHEN** o usuário clica em "Copiar link"
- **THEN** o link é copiado para a área de transferência
- **AND** o botão exibe "Copiado!" por ~2 segundos antes de voltar ao texto original

#### Scenario: Fichário privado não exibe botão
- **WHEN** o dono acessa um fichário privado
- **THEN** o botão "Copiar link" NÃO é exibido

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

### Requirement: Usuário pode buscar fichários públicos por nome do fichário
O sistema SHALL permitir busca por nome do fichário na aba Explorar, com correspondência parcial e case-insensitive. A busca é executada a cada alteração do campo (ou ao submeter).

#### Scenario: Busca por termo parcial no nome do fichário
- **WHEN** o usuário digita parte do nome de um fichário no campo de busca
- **THEN** apenas fichários públicos cujo nome contém o termo (case-insensitive) são exibidos

#### Scenario: Nenhum resultado para a busca
- **WHEN** o usuário digita um termo que não corresponde a nenhum fichário público
- **THEN** o sistema exibe mensagem de "nenhum resultado encontrado"

### Requirement: Usuário pode buscar fichários públicos pelo nome do dono
O sistema SHALL permitir busca pelo nome de exibição do dono do fichário na aba Explorar, com correspondência parcial e case-insensitive, usando a tabela `profiles`.

#### Scenario: Busca pelo nome de um usuário
- **WHEN** o usuário digita parte do nome de um usuário no campo de busca por usuário
- **THEN** apenas fichários públicos cujo dono tem nome correspondente são exibidos

#### Scenario: Busca combinada (nome do fichário e nome do usuário)
- **WHEN** o usuário preenche ambos os campos
- **THEN** o sistema aplica os dois filtros simultaneamente (AND)

### Requirement: Tabela `profiles` mantém nomes de exibição consultáveis publicamente
O sistema SHALL persistir o `display_name` de cada usuário autenticado em uma tabela `profiles` com RLS de SELECT para qualquer usuário autenticado. A tabela é populada automaticamente no registro (via trigger) e por upsert no login (para usuários existentes).

#### Scenario: Novo usuário tem perfil criado ao registrar
- **WHEN** um usuário cria uma conta com display_name
- **THEN** uma linha é inserida em `profiles` com o mesmo id e display_name

#### Scenario: Usuário existente tem perfil criado no login
- **WHEN** um usuário sem linha em `profiles` faz login
- **THEN** o sistema faz upsert em `profiles` com seu display_name atual

#### Scenario: Perfil é consultável por outros usuários autenticados
- **WHEN** qualquer usuário autenticado busca na aba Explorar por nome de usuário
- **THEN** o sistema usa a tabela `profiles` para filtrar por display_name
