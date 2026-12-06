# Proposal

## Why

Fichários públicos existem mas nenhum usuário consegue descobrir ou acessar os de outros sem um link direto. Falta uma forma de compartilhar e uma forma de explorar o que a comunidade está colecionando.

## What Changes

- **Botão de compartilhar**: em qualquer fichário público (tanto na página de detalhe quanto na lista), um botão "Copiar link" copia a URL direta (`/ficharios/:id`) para a área de transferência
- **Aba "Explorar"** na tela de fichários: lista fichários públicos de todos os usuários, com busca por nome do usuário e/ou nome do fichário
- **Tabela `profiles`** no Supabase: espelha o `display_name` de `auth.users.user_metadata` em uma tabela pública consultável; populada automaticamente por trigger na criação de conta e via upsert no login (para usuários existentes)
- A busca na aba Explorar é case-insensitive com `ILIKE` e retorna: nome do fichário, nome do dono, e link para o fichário

## Capabilities

### New Capabilities

- `collections/public-discovery`: Exploração e compartilhamento de fichários públicos — botão de copiar link, aba "Explorar" com busca por nome de usuário e nome de fichário

### Modified Capabilities

*(nenhuma — o comportamento de visibilidade dos fichários não muda, apenas se adiciona UX de compartilhamento e descoberta)*

## Impact

- **Supabase**: nova tabela `profiles` (`id uuid FK auth.users`, `display_name text`, `created_at`); trigger `on_auth_user_created` para popular ao registrar; RLS SELECT público para usuários autenticados
- **FichariosPage**: nova aba "Explorar" ao lado de "Meus Fichários"; botão "Copiar link" em cada card de fichário público do usuário
- **FicharioDetailPage**: botão "Copiar link" no cabeçalho quando o fichário for público (visível para donos e visitantes)
- **AuthContext / LoginPage**: upsert em `profiles` ao fazer login (cobre usuários existentes sem trigger)
- **Nova rota** (opcional): `/explorar` como rota dedicada, ou tab inline em `/ficharios`
- **Sem quebra**: a lógica de RLS de fichários e folhas não muda
