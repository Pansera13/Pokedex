# Design

## Context

O app usa React + Vite, Supabase e Tailwind. A tabela `profiles` já está planejada pela change `public-ficharios-discovery` com colunas `id`, `display_name` e `created_at`. O `display_name` atual é lido de `session.user.user_metadata.display_name` em vários componentes. Não existe página de perfil nem bucket de avatars. Ver `proposal.md` para motivação.

## Goals / Non-Goals

**Goals:**
- Página `/perfil` com edição de nome e foto
- Bucket `avatars` privado no Storage com RLS
- `profiles` estendido com `avatar_url`
- `AuthContext` passa a ser a fonte de verdade para `display_name` e `avatar_url`
- Avatar circular no cabeçalho (inicial como fallback)

**Non-Goals:**
- Alteração de email ou senha
- Bio, localização ou outros campos de perfil
- Perfil público com página visitável por outros usuários
- Crop/redimensionamento de imagem no cliente

## Decisions

### 1. `profiles` como fonte de verdade — não `user_metadata`

Componentes que hoje leem `session.user.user_metadata.display_name` passam a ler `profile.display_name` do `AuthContext`. Isso evita divergência entre o que está no Supabase Auth e no banco.

Ao salvar o nome, fazemos as duas coisas:
1. `supabase.from('profiles').upsert({ id, display_name })`
2. `supabase.auth.updateUser({ data: { display_name } })`

A segunda mantém `user_metadata` em sincronia para o trigger de novos usuários e para código legado que ainda leia `user_metadata`.

### 2. Bucket `avatars` privado + signed URL

**Por quê privado?** A foto é privada — somente o dono pode ver. Bucket privado com RLS é a única forma de garantir isso no Supabase Storage.

**Acesso**: `supabase.storage.from('avatars').createSignedUrl(path, 60 * 60 * 24 * 7)` (7 dias). A signed URL é gerada no `AuthContext` após carregar o perfil e disponibilizada como `profile.avatarSignedUrl`. Expirar em 7 dias é aceitável: o usuário faz login com frequência maior que isso.

**Path do arquivo**: `{user_id}/avatar.{ext}` — fixo por usuário. Trocar a foto faz `upload` com `upsert: true` no mesmo path, substituindo o arquivo anterior automaticamente. Sem necessidade de deletar o arquivo antigo.

**Alternativa descartada — bucket público com UUID no filename**: mais simples, mas qualquer pessoa com o link consegue ver a foto. Não atende ao requisito de privacidade.

### 3. `AuthContext` carrega perfil após login

No `onAuthStateChange` ao detectar `SIGNED_IN`:
```js
const { data } = await supabase.from('profiles').select('display_name, avatar_url').eq('id', userId).single()
if (data?.avatar_url) {
  const { data: { signedUrl } } = await supabase.storage.from('avatars').createSignedUrl(data.avatar_url, 604800)
  setProfile({ ...data, avatarSignedUrl: signedUrl })
} else {
  setProfile(data)
}
```

Isso cobre a persistência entre sessões: a foto é carregada do banco, não de localStorage.

### 4. Validação de arquivo

No `input[type=file]` usar `accept="image/*"`. Verificação extra no handler: se `file.type` não começa com `image/`, exibir erro e não fazer upload.

Tamanho máximo: 2 MB (verificado no cliente antes do upload). Sem redimensionamento — o usuário envia a imagem original; CSS aplica `object-fit: cover` para o avatar circular.

### 5. `ProfilePage` como página dedicada em `/perfil`

Uma rota protegida por `AuthGuard`. Não é um modal, para que caiba bem em mobile e dê espaço para preview da foto. Formulário com dois campos (nome + foto) e um único botão "Salvar" que faz ambas as operações em paralelo quando há mudanças.

## Risks / Trade-offs

- **Signed URL expira em 7 dias**: se o usuário ficar offline por mais de 7 dias sem abrir o app, o avatar do cabeçalho ficará quebrado até o próximo login (onde nova URL é gerada). Mitigação: regenerar a URL ao detectar erro 403 no `<img>` via `onError`.
- **Dependência de `public-ficharios-discovery`**: esta change assume que a tabela `profiles` já existe. Se `public-ficharios-discovery` não for aplicada antes, a migration desta change deve criar a tabela completa. Mitigação: tasks incluem passo condicional.

## Migration Plan

1. Adicionar coluna `avatar_url text` à tabela `profiles` (ou criar a tabela completa se `public-ficharios-discovery` não estiver aplicada)
2. Criar bucket `avatars` no Storage com RLS: somente `auth.uid()::text = (storage.foldername(name))[1]`
3. Atualizar `AuthContext` para carregar perfil e gerar signed URL ao SIGNED_IN
4. Atualizar componentes que leem `user_metadata.display_name` → `profile.display_name`
5. Adicionar rota `/perfil` e `ProfilePage`
6. Adicionar avatar/botão de perfil no cabeçalho da `HomePage`
7. **Rollback**: remover rota e `ProfilePage`; bucket pode ser mantido (vazio por padrão); reverter `AuthContext` para leitura de `user_metadata`
