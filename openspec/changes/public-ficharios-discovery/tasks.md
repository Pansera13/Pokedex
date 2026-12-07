# Tasks

## 1. Banco de Dados (Supabase)

- [x] 1.1 Criar tabela `profiles` (`id uuid PK references auth.users(id) on delete cascade`, `display_name text NOT NULL`, `created_at timestamptz default now()`) e verificar que aparece no painel
- [x] 1.2 Habilitar RLS em `profiles`: SELECT para qualquer autenticado (`auth.role() = 'authenticated'`); INSERT/UPDATE apenas para o próprio usuário (`auth.uid() = id`); verificar com dois usuários distintos
- [x] 1.3 Criar trigger `handle_new_user` em `auth.users` AFTER INSERT que insere linha em `profiles` com `id` e `display_name` de `new.raw_user_meta_data`; verificar que novo registro gera linha em `profiles`

## 2. Upsert de perfil no AuthContext

- [x] 2.1 No `AuthContext`, após detectar `SIGNED_IN` em `onAuthStateChange`, fazer `supabase.from('profiles').upsert({ id: session.user.id, display_name: session.user.user_metadata.display_name })` para cobrir usuários existentes sem trigger; verificar que usuários antigos passam a ter linha em `profiles` após login

## 3. Botão "Copiar link" no FicharioDetailPage

- [x] 3.1 Adicionar estado `copied` (bool, default false) no `FicharioDetailPage`; quando `fichario.is_public === true`, renderizar botão "Copiar link" (ou "Copiado!" quando `copied`) no cabeçalho, visível para dono e visitante; ao clicar, chamar `navigator.clipboard.writeText(...)` com a URL do fichário e setar `copied = true` por 2 segundos; verificar em fichário público e confirmar ausência em fichário privado

## 4. Botão "Copiar link" na lista em FichariosPage

- [x] 4.1 Em cada card de fichário público na lista "Meus Fichários" da `FichariosPage`, adicionar ícone/botão de compartilhar ao lado do badge "🌐 Público"; clicar copia o link e exibe feedback; verificar que fichários privados não exibem o botão

## 5. Aba "Explorar" em FichariosPage

- [x] 5.1 Adicionar estado `tab` (`'meus' | 'explorar'`, padrão `'meus'`) e dois botões de tab no topo do conteúdo da `FichariosPage`; verificar que alternar tabs troca o conteúdo exibido
- [x] 5.2 Na aba "Explorar", adicionar dois campos de busca: "Nome do fichário" e "Nome do usuário"; ao montar a aba e ao alterar qualquer campo (debounce 300 ms), executar query no Supabase: `ficharios?is_public=eq.true` com join em `profiles` e filtros `ilike` condicionais; verificar que a query retorna fichários de outros usuários
- [x] 5.3 Renderizar os resultados como cards com: nome do fichário, "por {display_name}", badge de formato (ex: "3×3"), botão "Abrir" que navega para `/ficharios/:id?mode=${mode}`; verificar que clicar em "Abrir" abre o fichário corretamente em modo somente leitura
- [x] 5.4 Exibir mensagem "Nenhum fichário público encontrado" quando a lista estiver vazia (sem filtros ou sem resultados para a busca); verificar o estado vazio

## 6. Verificação de Integração

- [ ] 6.1 Criar fichário público, copiar link, abrir em aba anônima/outro usuário e confirmar acesso somente leitura
- [ ] 6.2 Na aba Explorar, buscar por nome do fichário criado e confirmar que aparece; buscar por nome do dono e confirmar que aparece; combinar os dois filtros e confirmar interseção
- [ ] 6.3 Confirmar que fichários privados NÃO aparecem na aba Explorar nem quando o link é copiado manualmente e acessado por outro usuário
