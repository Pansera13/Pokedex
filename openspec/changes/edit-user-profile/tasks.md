# Tasks

## 1. Banco de Dados (Supabase)

- [x] 1.1 Adicionar coluna `avatar_url text` à tabela `profiles` (se a tabela já existir de `public-ficharios-discovery`); caso contrário, criar a tabela completa: `id uuid PK references auth.users(id) on delete cascade`, `display_name text NOT NULL`, `avatar_url text`, `created_at timestamptz default now()`; verificar que a coluna aparece no painel
- [x] 1.2 Criar bucket `avatars` no Supabase Storage como privado (não público); adicionar política de Storage RLS: `auth.uid()::text = (storage.foldername(name))[1]` para INSERT, SELECT, UPDATE e DELETE; verificar que um usuário logado consegue fazer upload e outro usuário recebe erro de permissão

## 2. AuthContext — carregar perfil após login

- [x] 2.1 No `AuthContext`, ao detectar `SIGNED_IN` em `onAuthStateChange`, fazer SELECT em `profiles` (`display_name`, `avatar_url`) para o `id` do usuário; se `avatar_url` existir, gerar signed URL com validade de 7 dias via `supabase.storage.from('avatars').createSignedUrl(...)`; expor `profile` (`{ display_name, avatar_url, avatarSignedUrl }`) e `setProfile` via contexto; verificar que `profile.display_name` fica disponível no contexto após login
- [x] 2.2 Substituir todas as leituras de `session?.user?.user_metadata?.display_name` nos componentes existentes (`HomePage.jsx` e outros) por `profile?.display_name`; verificar que o nome exibido no cabeçalho continua correto após login

## 3. Avatar no cabeçalho

- [x] 3.1 Na `HomePage` (e demais páginas com header), adicionar elemento clicável no lugar do texto de nome: se `profile.avatarSignedUrl` existir, exibir `<img>` circular com a foto; caso contrário, exibir a inicial do `display_name` em círculo colorido; ao clicar, navegar para `/perfil`; verificar comportamento com e sem foto cadastrada
- [x] 3.2 Adicionar handler `onError` no `<img>` do avatar para regenerar a signed URL via `supabase.storage.from('avatars').createSignedUrl(...)` quando ela expirar (retorno 403); atualizar `profile.avatarSignedUrl` no contexto; verificar que o avatar não fica quebrado após simular expiração

## 4. ProfilePage — página de perfil

- [x] 4.1 Criar `src/pages/ProfilePage.jsx` com rota protegida `/perfil` em `App.jsx`; a página exibe o nome atual, o avatar atual (ou inicial como fallback) e dois campos de edição: nome e foto; verificar que a rota existe e renderiza sem erros
- [x] 4.2 Implementar edição de nome: campo input pré-preenchido com `profile.display_name`; ao clicar em "Salvar", chamar `supabase.from('profiles').upsert(...)` e `supabase.auth.updateUser({ data: { display_name } })`; atualizar `profile` no contexto via `setProfile`; exibir feedback de sucesso; verificar que o novo nome aparece no cabeçalho imediatamente após salvar
- [x] 4.3 Bloquear salvamento de nome vazio: exibir mensagem de erro se o campo estiver em branco ao tentar salvar; verificar que nenhuma chamada ao Supabase é feita nesse caso
- [x] 4.4 Implementar upload de foto: `input[type=file accept="image/*"]`; ao selecionar arquivo, fazer upload para `avatars/{user_id}/avatar.{ext}` com `upsert: true`; salvar o path em `profiles.avatar_url`; gerar nova signed URL e atualizar `profile.avatarSignedUrl` no contexto; exibir preview imediatamente após upload; verificar que a foto aparece no cabeçalho sem relogar
- [x] 4.5 Validar tipo e tamanho do arquivo antes do upload: se `file.type` não iniciar com `image/` ou tamanho > 2 MB, exibir mensagem de erro e não fazer upload; verificar que arquivo PDF e arquivo > 2 MB são rejeitados com mensagem

## 5. Verificação de Integração

- [x] 5.1 Fazer upload de foto, fazer logout, logar novamente e confirmar que a foto é exibida no cabeçalho sem novo upload
- [x] 5.2 Trocar o nome, confirmar que aparece imediatamente no cabeçalho e na página de perfil; depois relogar e confirmar que o nome novo persiste
- [x] 5.3 Confirmar que a página de perfil não exibe campos de email ou senha
- [x] 5.4 Confirmar que tentar acessar o arquivo `avatars/{user_id}/avatar.*` de outro usuário autenticado resulta em erro de permissão no Storage
