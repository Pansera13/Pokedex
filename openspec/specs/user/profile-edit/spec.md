# user/profile-edit Specification

## Purpose
Permite que o usuário visualize e edite seu perfil — nome de exibição (público) e foto de perfil (privada) — com persistência entre sessões via banco de dados.

## Requirements

### Requirement: Usuário pode alterar seu nome de exibição
O sistema SHALL permitir que o usuário autenticado atualize seu `display_name` a partir da página de perfil. Ao salvar, o novo nome SHALL ser persistido em `profiles.display_name` e em `auth.users.user_metadata`.

#### Scenario: Nome alterado com sucesso
- **WHEN** o usuário digita um novo nome no campo e clica em "Salvar"
- **THEN** o novo nome é exibido na página de perfil e no cabeçalho sem necessidade de relogar

#### Scenario: Campo nome vazio
- **WHEN** o usuário apaga o nome e tenta salvar com campo vazio
- **THEN** o sistema exibe uma mensagem de erro e NÃO persiste a alteração

### Requirement: Usuário pode fazer upload de foto de perfil
O sistema SHALL permitir que o usuário autenticado selecione e envie uma imagem como foto de perfil. A foto SHALL ser armazenada em um bucket privado `avatars` no Supabase Storage e a URL do arquivo SHALL ser salva em `profiles.avatar_url`.

#### Scenario: Upload de foto com sucesso
- **WHEN** o usuário seleciona um arquivo de imagem e clica em "Salvar"
- **THEN** a foto é exibida como avatar do usuário na página de perfil e no cabeçalho

#### Scenario: Troca de foto
- **WHEN** o usuário já possui foto e seleciona uma nova imagem
- **THEN** a nova foto substitui a anterior e o arquivo antigo é removido do Storage

#### Scenario: Formato inválido
- **WHEN** o usuário tenta fazer upload de um arquivo que não é imagem
- **THEN** o sistema exibe uma mensagem de erro e NÃO realiza o upload

### Requirement: Foto de perfil persiste entre sessões
O sistema SHALL carregar a foto de perfil do usuário a partir do banco de dados em cada login, de forma que a foto exibida após relogar seja a mesma do último upload.

#### Scenario: Foto mantida após logout e login
- **WHEN** o usuário faz logout e depois faz login novamente
- **THEN** a foto de perfil anterior é exibida sem necessidade de novo upload

### Requirement: Foto de perfil é privada
O sistema SHALL garantir que somente o próprio usuário consiga ler e escrever seus arquivos no bucket `avatars`. Nenhum outro usuário autenticado pode acessar a foto de outro usuário.

#### Scenario: Acesso negado a foto de outro usuário
- **WHEN** um usuário tenta acessar diretamente o arquivo de avatar de outro usuário no bucket
- **THEN** o Storage retorna erro de permissão negada

### Requirement: Página de perfil acessível a partir do cabeçalho
O sistema SHALL exibir no cabeçalho das páginas principais um elemento clicável (avatar ou botão) que navega para a página de perfil `/perfil`.

#### Scenario: Navegação para perfil
- **WHEN** o usuário clica no avatar/botão de perfil no cabeçalho
- **THEN** o usuário é navegado para a página `/perfil`

#### Scenario: Avatar exibido no cabeçalho
- **WHEN** o usuário possui foto de perfil cadastrada
- **THEN** a foto é exibida como avatar circular no cabeçalho

#### Scenario: Inicial como fallback
- **WHEN** o usuário não possui foto de perfil
- **THEN** o cabeçalho exibe a inicial do nome do usuário no lugar do avatar

### Requirement: Email e senha não são alteráveis na página de perfil
O sistema SHALL omitir campos de email e senha da página de perfil. Esses dados NÃO podem ser modificados por esta interface.

#### Scenario: Campos ausentes
- **WHEN** o usuário acessa a página de perfil
- **THEN** não há campo de email nem de senha disponível para edição
