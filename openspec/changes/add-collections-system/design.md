# Design

## Context

O app usa React + Vite, Supabase (auth + banco + Storage) e Tailwind v4. A Pokédex (PC e Mobile) já existe em `/pc` e `/mobile` com paginação própria. Ver `proposal.md` para motivação.

## Goals / Non-Goals

**Goals:**
- Fichários customizados com folhas de quadradinhos em proporção TCG, persistidos no Supabase
- Modal de edição de slot com upload de foto, coleção, idioma, raridade, notas
- Formato de grade configurável por fichário (cols × rows)
- Navegação por folhas uma de cada vez (prev/next)
- Modos explícitos de Mesclar / Desmesclar espaços
- Pokédex como fichário padrão sempre visível, sem "Adicionar folha"
- RLS garantindo isolamento por `user_id`, com leitura pública para fichários `is_public`
- Filtro de coleção como texto livre com sugestões

**Non-Goals:**
- Fotos ou dados de Pokémon em fichários customizados
- Reordenação de folhas (ordem de criação é suficiente)
- Descoberta de fichários públicos de outros usuários (acesso só por link)

## Decisions

### 1. Estrutura de tabelas

```
ficharios
  id          uuid PK default gen_random_uuid()
  user_id     uuid NOT NULL references auth.users(id) on delete cascade
  name        text NOT NULL
  is_public   boolean NOT NULL default false
  cols        integer NOT NULL default 3
  rows        integer NOT NULL default 3
  created_at  timestamptz default now()

folhas
  id            uuid PK default gen_random_uuid()
  fichario_id   uuid NOT NULL references ficharios(id) on delete cascade
  position      int NOT NULL   -- ordem sequencial (0-indexed)
  slots         jsonb NOT NULL default '[]'
  created_at    timestamptz default now()
```

**Estrutura de `slots`:** array de `cols*rows` posições. Cada posição é `null` (pertence a slot mestre adjacente) ou um objeto:

```json
{
  "occupied": false,
  "colspan": 1,
  "rowspan": 1,
  "image_url": null,
  "collection": null,
  "language": null,
  "rarity": null,
  "notes": null
}
```

Campos de metadados:
- `image_url`: URL pública do bucket `slot-images` (ou null)
- `collection`: string de texto livre (nome da coleção TCG)
- `language`: enum — `JA | PT_BR | KO | EN | OTHER` (ou null)
- `rarity`: enum — `COMMON | UNCOMMON | RARE | HOLO_RARE | ULTRA_RARE | SECRET_RARE` (ou null)
- `notes`: texto livre (ou null)

Exemplo de folha com dois quadradinhos mesclados horizontalmente nas posições 0 e 1:
```json
[
  { "occupied": false, "colspan": 2, "rowspan": 1, "image_url": null, "collection": null, "language": null, "rarity": null, "notes": null },
  null,
  { "occupied": false, "colspan": 1, "rowspan": 1, ... },
  ...
]
```

O frontend usa `colspan`/`rowspan` diretamente no CSS grid. `null` = célula não renderizada. Desmesclar restaura as posições `null` como `makeSlot()` (todos os campos a default).

**Restrição de mesclagem**: apenas retângulos contíguos são válidos. `validateRect(selected, cols)` valida antes de salvar.

### 2. Supabase Storage — bucket `slot-images`

Bucket público `slot-images` com 4 políticas RLS:
- **auth_upload**: usuário autenticado faz INSERT no path `{userId}/**`
- **public_read**: SELECT sem autenticação (bucket público)
- **auth_update**: usuário autenticado faz UPDATE no path `{userId}/**`
- **auth_delete**: usuário autenticado faz DELETE no path `{userId}/**`

Path de upload: `${userId}/${ficharioId}/${folhaId}/${slotIdx}.${ext}` com `upsert: true` — substituição automática ao trocar imagem.

URL pública: `${VITE_SUPABASE_URL}/storage/v1/object/public/slot-images/${path}`

### 3. RLS e visibilidade

`ficharios` recebe duas políticas de SELECT separadas:
- **Dono**: `auth.uid() = user_id` (leitura + escrita total)
- **Público**: `is_public = true` (SELECT apenas)

INSERT/UPDATE/DELETE continuam restritos ao dono.

`folhas` herda via EXISTS:
- SELECT: `EXISTS (SELECT 1 FROM ficharios f WHERE f.id = fichario_id AND (f.user_id = auth.uid() OR f.is_public = true))`
- INSERT/UPDATE/DELETE: `EXISTS (SELECT 1 FROM ficharios f WHERE f.id = fichario_id AND f.user_id = auth.uid())`

O frontend detecta dono via `session.user.id === fichario.user_id` e oculta todos os controles de edição para visitantes.

### 4. Formato de grade por fichário

`cols` e `rows` são colunas da tabela `ficharios` (default 3×3). O frontend exibe controles de formato no cabeçalho da página de detalhe. Alterar o formato com folhas existentes requer confirmação e deleta todas as folhas — sem migração de JSONB porque o formato das folhas existentes ficaria incompatível.

PC usa tamanho fixo físico: `gridTemplateColumns: repeat(${cols}, 4cm)`, `gridTemplateRows: repeat(${rows}, 5.59cm)`.

Mobile usa largura fluida: `gridTemplateColumns: repeat(${cols}, 1fr)`, altura calculada via ResizeObserver: `fluidCardHeight = fluidCardWidth * (88/63)`.

### 5. Pokédex como fichário padrão

A Pokédex não é uma linha em `ficharios` — é um card especial no frontend. As rotas `/pc` e `/mobile` continuam existindo. A tela de fichários (`/ficharios`) exibe um card fixo "Pokédex" apontando para `/pc` ou `/mobile` conforme `?mode=`. O botão "Adicionar folha" foi removido da Pokédex.

### 6. Navegação por folhas

`FicharioDetailPage` exibe uma folha por vez com paginação (Folha N de M). Clicando em "+ Adicionar folha" cria nova folha no banco e navega automaticamente para ela.

### 7. Mesclar / Desmesclar

**Mesclar**: botão "Mesclar espaços" ativa `mergeMode`. O usuário clica em slots (highlight roxo), confirma via botão "Confirmar". Validação em tempo real: `validateRect(selected, cols)` — só permite retângulos contíguos.

**Desmesclar**: botão "Desmesclar" ativa `unmergeMode`. Todos os slots mesclados recebem `ring-orange-400` (highlight laranja). O usuário clica em qualquer slot mesclado para desmesclar imediatamente, sem confirmação adicional.

Ambos os modos são mutuamente exclusivos e têm botão "Cancelar" / "Encerrar".

### 8. Modal de slot (SlotModal)

Abre ao clicar em qualquer slot no modo normal (sem merge/unmerge ativos). Exibe:
- Preview da imagem (w-32, proporção 63:88) ou placeholder
- Botão de upload / troca de imagem (somente dono)
- Campos: Coleção (texto livre), Idioma (select), Raridade (select), Notas (textarea)
- Botões: Salvar, Cancelar, Desmarcar espaço (se ocupado), Desmesclar (se slot mesclado)
- Em modo somente leitura: exibe os dados sem inputs

### 9. Filtro de coleção

`FilterPanel.jsx` usa `<input type="text" list="collection-suggestions">` + `<datalist>` populado das coleções existentes no banco. Permite digitar qualquer nome de coleção — não limitado às já cadastradas.

### 10. Propagação de mode

Todos os links e navigates no fluxo de fichários incluem `?mode=pc|mobile`. Isto garante que o botão "← Voltar" retorne para a galeria correta e a Pokédex seja acessada no modo certo.

### 11. Rotas

```
/ficharios          → FichariosPage
/ficharios/new      → NewFicharioPage
/ficharios/:id      → FicharioDetailPage
```

Todas dentro do `AuthGuard`. As rotas `/pc` e `/mobile` continuam inalteradas.

### 12. Persistência de slots

Ao salvar o modal ou confirmar merge/unmerge, o frontend faz UPDATE otimista (atualiza estado local imediatamente) e depois `update` no Supabase com o array `slots` completo. Sem debounce — cada ação é um write individual.

### 13. Grade fluida na galeria mobile

A galeria PC usa `gridTemplateColumns: repeat(${cols}, 4cm)`. A mobile usa `repeat(${cols}, 1fr)` com `gridAutoRows` calculado por ResizeObserver:

```js
const obs = new ResizeObserver(entries => setContainerWidth(entries[0].contentRect.width))
const cardWidth = (containerWidth - GAP * (cols - 1)) / cols
const cardHeight = cardWidth * (88 / 63)
```

O ref do ResizeObserver fica no div persistente externo (não no grid), evitando bug de ref nula quando não há folhas.

## Risks / Trade-offs

- **JSONB slots:** atualização do array inteiro a cada ação — aceitável para o volume esperado
- **Alterar formato deleta folhas:** trade-off de simplicidade — migrar slots de N×M para N'×M' seria complexo
- **Storage público:** imagens de slots são públicas por URL — adequado pois fichários públicos já expõem o conteúdo

## Migration Plan

1. Criar tabelas `ficharios` e `folhas` via migration SQL no Supabase (incluindo `cols` e `rows`)
2. Habilitar RLS com políticas por `user_id`
3. Criar bucket `slot-images` com políticas RLS de storage
4. Deploy do frontend — novas rotas não afetam as existentes
5. **Rollback**: remover novas rotas de `App.jsx`, dropar tabelas e bucket
