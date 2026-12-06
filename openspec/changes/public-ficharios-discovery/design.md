# Design

## Context

O app usa React + Vite, Supabase e Tailwind. `ficharios.is_public` já existe e as políticas RLS já permitem SELECT para qualquer autenticado. `display_name` vive em `auth.users.user_metadata` que não é diretamente consultável pelo cliente. Ver `proposal.md` para motivação.

## Goals / Non-Goals

**Goals:**
- Botão "Copiar link" em fichários públicos (Clipboard API)
- Aba "Explorar" em FichariosPage com busca por nome de fichário e nome do dono
- Tabela `profiles` para tornar display_names consultáveis

**Non-Goals:**
- Feed social, curtidas, comentários
- Paginação cursor-based (offset simples é suficiente)
- Perfil de usuário público além do display_name

## Decisions

### 1. Tabela `profiles`

```
profiles
  id           uuid PK references auth.users(id) on delete cascade
  display_name text NOT NULL
  created_at   timestamptz default now()
```

RLS:
- SELECT: qualquer usuário autenticado (`auth.role() = 'authenticated'`)
- INSERT/UPDATE: apenas o próprio usuário (`auth.uid() = id`)

**Trigger** `handle_new_user` em `auth.users` AFTER INSERT → insere em `profiles`. Cobre novos registros automaticamente.

**Upsert no login**: no `AuthContext`, após `supabase.auth.getSession()` ou `onAuthStateChange` detectar `SIGNED_IN`, faz `supabase.from('profiles').upsert({ id, display_name })`. Isso cobre usuários existentes sem trigger.

### 2. Botão "Copiar link"

Usa `navigator.clipboard.writeText(window.location.origin + '/ficharios/' + id)`. Estado local `copied` (bool) → timeout de 2 s para resetar. Aparece somente quando `fichario.is_public === true`. Visível para dono e visitante.

Em FichariosPage (lista), cada card de fichário público do próprio usuário mostra um ícone de compartilhar/copiar ao lado do badge "Público".

### 3. Aba "Explorar" em FichariosPage

Tab state: `'meus' | 'explorar'`. Padrão: `'meus'`.

Query na aba Explorar:
```sql
SELECT f.id, f.name, f.cols, f.rows, f.created_at, p.display_name AS owner_name
FROM ficharios f
JOIN profiles p ON p.id = f.user_id
WHERE f.is_public = true
  AND (? = '' OR f.name ILIKE '%' || ? || '%')
  AND (? = '' OR p.display_name ILIKE '%' || ? || '%')
ORDER BY f.created_at DESC
LIMIT 50
```

No cliente (Supabase JS v2):
```js
let q = supabase
  .from('ficharios')
  .select('id, name, cols, rows, created_at, profiles!inner(display_name)')
  .eq('is_public', true)
  .order('created_at', { ascending: false })
  .limit(50)

if (nameFilter) q = q.ilike('name', `%${nameFilter}%`)
if (userFilter) q = q.ilike('profiles.display_name', `%${userFilter}%`)
```

A query roda ao montar a aba e ao alterar qualquer filtro (debounce 300 ms para evitar queries a cada tecla).

### 4. Exibição dos resultados

Cada card da aba Explorar mostra:
- Nome do fichário (bold)
- Nome do dono (texto menor, ex: "por Lucas")
- Badge formato (ex: "3×3")
- Botão "Abrir" → `navigate('/ficharios/:id?mode=...')`

### 5. Propagação de mode

A aba Explorar usa o mesmo `?mode=` da FichariosPage para que o link de abertura do fichário use o modo correto.

## Migration Plan

1. Migration SQL: criar tabela `profiles` + RLS + trigger
2. Upsert em `profiles` no AuthContext ao detectar SIGNED_IN
3. Frontend: botão Copiar Link em FicharioDetailPage e FichariosPage
4. Frontend: aba Explorar em FichariosPage
5. **Rollback**: remover aba Explorar, remover botão; dropar tabela `profiles`
