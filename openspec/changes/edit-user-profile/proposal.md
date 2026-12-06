# Proposal

## Why

Atualmente o usuário não consegue alterar seu nome de exibição nem adicionar uma foto de perfil após o cadastro. Sem isso, não há identidade visual própria no app, e o nome exibido fica permanentemente preso ao valor digitado no registro.

## What Changes

- **Nova página `/perfil`**: acessível a partir de um botão/avatar no cabeçalho da HomePage (e demais páginas com header); exibe os dados atuais do usuário e permite editá-los
- **Edição de nome de exibição** (`display_name`): alterável pelo usuário; ao salvar, atualiza tanto `profiles.display_name` quanto `auth.users.user_metadata` para manter sincronia
- **Foto de perfil**: upload para bucket privado `avatars` no Supabase Storage; URL do arquivo é salva em `profiles.avatar_url`; exibida no header e na página de perfil via URL assinada (signed URL); persiste entre logouts pois é carregada do banco ao logar
- **Foto privada**: bucket `avatars` com RLS — somente o próprio usuário consegue ler e escrever seus arquivos; ninguém mais vê a foto
- **Email e senha não alteráveis** nesta tela
- **Coluna `avatar_url`** adicionada à tabela `profiles` (criada pela change `public-ficharios-discovery`)
- **AuthContext estendido**: ao detectar `SIGNED_IN`, carrega o perfil (`display_name` + `avatar_url`) e disponibiliza via contexto; components param de ler `user_metadata.display_name` diretamente

## Capabilities

### New Capabilities

- `user/profile-edit`: Edição de perfil do usuário — nome de exibição (público) e foto de perfil (privada); persistência via tabela `profiles` e bucket `avatars`

### Modified Capabilities

*(nenhuma — nenhuma spec de requisito existente muda)*

## Impact

- **Supabase**: nova coluna `avatar_url text` em `profiles`; bucket `avatars` privado com RLS (INSERT/SELECT/UPDATE/DELETE apenas para o próprio usuário)
- **AuthContext**: carrega `profiles` após login; expõe `profile` (`{ display_name, avatar_url }`) e `setProfile` via contexto
- **HomePage** (e outros headers): substitui leitura de `user_metadata.display_name` por `profile.display_name`; adiciona avatar/botão de perfil que navega para `/perfil`
- **Nova rota `/perfil`** (`ProfilePage`): formulário com campo de nome, preview de avatar atual, input de arquivo para trocar foto, botão salvar
- **Dependência**: a tabela `profiles` é criada pela change `public-ficharios-discovery`; esta change adiciona `avatar_url` a ela e assume que `id` + `display_name` já existem
