# Tasks

## 1. Banco de Dados (Supabase)

- [x] 1.1 Criar tabela `ficharios` (`id`, `user_id`, `name`, `is_public boolean default false`, `created_at`) e verificar que aparece no painel do Supabase
- [x] 1.2 Criar tabela `folhas` (`id`, `fichario_id`, `position`, `slots` jsonb, `created_at`) e verificar que aparece no painel
- [x] 1.3 Habilitar RLS em `ficharios`: política de dono (`auth.uid() = user_id`) para leitura e escrita; política adicional de SELECT para `is_public = true` (qualquer usuário autenticado); verificar que fichário privado de outro usuário retorna 0 linhas e fichário público retorna 1 linha
- [x] 1.4 Habilitar RLS em `folhas`: SELECT via EXISTS que aceita dono ou fichário público; INSERT/UPDATE/DELETE apenas para dono; verificar que folhas de fichário privado alheio são invisíveis e folhas de fichário público alheio são visíveis

## 2. Navegação e Roteamento

- [x] 2.1 Atualizar `HomePage` para adicionar botão "📂 Fichários" navegando para `/ficharios`; verificar que o botão aparece e a navegação funciona
- [x] 2.2 Registrar rotas `/ficharios`, `/ficharios/new` e `/ficharios/:id` dentro do `AuthGuard` em `App.jsx`; verificar que acessar `/ficharios` sem login redireciona para `/login`

## 3. Tela de Fichários (`FichariosPage`)

- [x] 3.1 Criar `src/pages/FichariosPage.jsx` com card fixo "Pokédex" (navega para `/pc`) em destaque e lista de fichários do usuário buscados do Supabase; verificar que a Pokédex aparece sempre e fichários criados aparecem abaixo
- [x] 3.2 Exibir mensagem e botão "Criar fichário" quando não há fichários customizados; verificar com usuário sem fichários
- [x] 3.3 Exibir botão de excluir em cada fichário customizado; ao confirmar, deletar do Supabase (cascade remove folhas) e atualizar a lista; verificar que o fichário desaparece

## 4. Criação de Fichário (`NewFicharioPage`)

- [x] 4.1 Criar `src/pages/NewFicharioPage.jsx` com campo de nome (obrigatório) e seletor de visibilidade (Público / Privado, padrão Privado); verificar que o formulário renderiza corretamente
- [x] 4.2 Ao submeter, inserir em `ficharios` com `is_public` conforme seleção e redirecionar para `/ficharios/:id` do novo fichário; verificar que o fichário aparece na lista com a visibilidade correta
- [x] 4.3 Bloquear submissão e exibir erro quando o nome estiver vazio; verificar que nenhuma linha é inserida no banco
- [x] 4.4 Na tela de detalhe do fichário (`FicharioDetailPage`), exibir opção de alternar visibilidade (público/privado) para o dono; ao alterar, fazer UPDATE em `is_public` e verificar que o acesso externo muda imediatamente

## 5. Detalhe do Fichário (`FicharioDetailPage`)

- [x] 5.1 Criar `src/pages/FicharioDetailPage.jsx` que busca o fichário por `id`; exibir em modo edição se `user_id === session.user.id`, em modo somente leitura se `is_public = true` e dono diferente, ou "Não encontrado" se privado e alheio
- [x] 5.2 Renderizar cada `folha` como uma grade 3×3 de quadradinhos; slots `true` exibem destaque visual (ex: fundo colorido), slots `false` exibem vazio; verificar que a grade renderiza corretamente
- [x] 5.3 Ao clicar em um quadradinho, alternar seu estado `occupied` no array `slots` localmente e fazer PATCH no Supabase; verificar que o estado persiste após recarregar a página
- [x] 5.4 Exibir botão "Adicionar folha" ao final da lista de folhas; ao clicar, inserir nova folha com `slots` inicializado como 9 objetos `{ occupied: false, colspan: 1, rowspan: 1 }` e `position` sequencial; verificar que a folha aparece imediatamente
- [x] 5.5 Implementar modo de seleção de slots para mesclagem: ao ativar o modo, o usuário clica em quadradinhos para selecioná-los; validar que a seleção forma um retângulo contíguo e exibir feedback visual quando inválida; verificar os cenários válido e inválido
- [x] 5.6 Ao confirmar mesclagem, atualizar o array `slots` substituindo as posições do retângulo: posição superior-esquerda recebe `colspan` e `rowspan` do bloco, demais posições viram `null`; salvar no Supabase e verificar que o slot mesclado renderiza com `grid-column: span N` e `grid-row: span N`
- [x] 5.7 Exibir opção "Desmesclar" ao clicar em slot mesclado; ao confirmar, restaurar todas as posições `null` do bloco como `{ occupied: false, colspan: 1, rowspan: 1 }` e a posição mestre como `{ occupied: false, colspan: 1, rowspan: 1 }`; salvar no Supabase e verificar que os slots individuais voltam a aparecer

## 6. Controles de Grade na Galeria Mobile

- [x] 6.1 Adicionar `useUserSettings` e `useRef` em `MobileGalleryPage.jsx`; ler `userSettings.mobile.cols` (padrão 2) e `userSettings.mobile.rows` (padrão 4); verificar que os valores padrão aparecem ao abrir `/mobile`
- [x] 6.2 Exibir controles de Colunas e Linhas na galeria mobile com a mesma aparência dos controles de PC; ao alterar, chamar `updateUserSettings({ mobile: { cols, rows } })`; verificar que os valores persistem após recarregar
- [x] 6.3 Substituir `gridTemplateColumns: repeat(${cols}, 4cm)` por `repeat(${cols}, 1fr)` e calcular `gridAutoRows` dinamicamente a partir da largura do container dividida pelo número de colunas, mantendo proporção 63:88; verificar que nenhuma grade causa scroll horizontal em nenhuma configuração de colunas

## 8. Botão "Adicionar folha" na Pokédex

- [x] 8.1 Adicionar botão "Adicionar folha" ao final de `GalleryPage` (`/pc`); ao clicar, salvar nova folha em `localStorage` com array de 9 slots; verificar que a folha persiste após recarregar
- [x] 8.2 Renderizar folhas extras da Pokédex (vindas do `localStorage`) como grades 3×3 de quadradinhos vazios após os cards da Pokédex; verificar que aparecem no final da galeria
- [x] 8.3 Replicar os passos 8.1 e 8.2 em `MobileGalleryPage` (`/mobile`); verificar que funciona em mobile

## 9. Verificação de Integração

- [x] 9.1 Criar um fichário, adicionar 3 folhas, marcar/desmarcar slots, mesclar e desmesclar quadradinhos, recarregar a página e confirmar que todos os estados persistiram
- [x] 9.2 Verificar com dois usuários distintos: fichário privado é invisível ao outro; fichário público é visível ao outro em modo somente leitura (sem botões de edição)
- [x] 9.3 Testar galeria mobile com 1, 2, 3 e 4 colunas e confirmar que nenhuma configuração causa scroll horizontal
- [x] 9.4 Confirmar que alterar colunas no mobile não altera a configuração de colunas do PC e vice-versa
- [x] 9.5 Confirmar que as rotas `/pc` e `/mobile` continuam funcionando normalmente sem regressões

## Workflow follow-up

- Arquivar a change após revisão com `openspec archive`.
