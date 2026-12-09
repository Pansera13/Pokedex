# collections/collection-manager Specification

## Purpose
Permite que usuários autenticados criem e gerenciem fichários (álbuns/binders) personalizados de colecionáveis, além do fichário padrão da Pokédex. Cada fichário é composto por folhas com grades de quadradinhos vazios que o usuário preenche conforme sua coleção física.

## Requirements

### Requirement: Pokédex é o fichário padrão sempre visível
O sistema SHALL exibir a Pokédex como fichário padrão na tela de fichários. A Pokédex não pode ser excluída nem renomeada pelo usuário.

#### Scenario: Acesso à tela de fichários
- **WHEN** o usuário autenticado acessa a tela principal
- **THEN** a Pokédex aparece em destaque como fichário padrão
- **AND** os fichários customizados do usuário aparecem abaixo

### Requirement: Usuário pode criar um fichário customizado
O sistema SHALL exibir uma tela de criação com nome (obrigatório), formato da folha em colunas × linhas e visibilidade (público ou privado, padrão privado). O fichário inicia sem nenhuma folha. O formato escolhido é fixo: não pode ser alterado depois da criação.

#### Scenario: Criação bem-sucedida
- **WHEN** o usuário preenche o nome, escolhe a visibilidade e confirma
- **THEN** o fichário é criado vazio com a visibilidade escolhida e aparece na lista do usuário

#### Scenario: Nome vazio
- **WHEN** o usuário tenta criar um fichário sem informar o nome
- **THEN** o sistema exibe erro e não cria o fichário

#### Scenario: Formato definido na criação
- **WHEN** o usuário escolhe colunas e linhas e cria o fichário
- **THEN** o fichário guarda esse formato e a tela do fichário o exibe como "definido na criação", sem campos para alterá-lo

#### Scenario: Aviso de formato fixo e prévia
- **WHEN** o usuário está na tela de criação
- **THEN** o sistema avisa que o formato não poderá ser alterado e mostra uma prévia com duas páginas abertas no formato escolhido

#### Scenario: Prévia não desloca o formulário
- **WHEN** o usuário altera colunas ou linhas na tela de criação
- **THEN** apenas o desenho da prévia muda, dentro de uma área de altura fixa
- **AND** nome, formato, visibilidade e botão de criar permanecem na mesma posição

### Requirement: Fichário público pode ser visualizado por outros usuários autenticados
Um fichário com visibilidade **pública** SHALL ser acessível (somente leitura) por qualquer pessoa que conheça o link, autenticada ou não. Fichários **privados** SHALL ser acessíveis somente pelo dono.

#### Scenario: Acesso de outro usuário a fichário público
- **WHEN** um usuário autenticado acessa `/ficharios/:id` de um fichário público de outro usuário
- **THEN** o sistema exibe o fichário em modo somente leitura (sem botões de editar, adicionar folha ou mesclar slots)

#### Scenario: Acesso sem login a fichário público
- **WHEN** um visitante não autenticado acessa `/ficharios/:id` de um fichário público
- **THEN** o sistema exibe o fichário e suas folhas em modo somente leitura

#### Scenario: Acesso sem login a fichário privado
- **WHEN** um visitante não autenticado acessa `/ficharios/:id` de um fichário privado
- **THEN** o sistema exibe tela de não encontrado e nenhum dado do fichário é retornado

#### Scenario: Acesso de outro usuário a fichário privado
- **WHEN** um usuário autenticado acessa `/ficharios/:id` de um fichário privado de outro usuário
- **THEN** o sistema exibe tela de não encontrado

#### Scenario: Usuário altera visibilidade do próprio fichário
- **WHEN** o dono do fichário altera a visibilidade de público para privado (ou vice-versa)
- **THEN** a alteração é salva e o acesso passa a seguir a nova regra imediatamente

#### Scenario: Troca de visibilidade pede confirmação dentro do app
- **WHEN** o dono clica no botão 🌐/🔒 do fichário
- **THEN** o sistema abre uma confirmação dentro do próprio app, que não depende de janelas nativas do navegador
- **AND** a tela só mostra o novo estado depois que o banco confirma a alteração

#### Scenario: Falha ao salvar visibilidade
- **WHEN** o banco recusa ou não confirma a troca de visibilidade
- **THEN** a confirmação permanece aberta exibindo a mensagem de erro e o botão continua mostrando o estado anterior

### Requirement: Usuário pode renomear ou excluir fichários customizados
O sistema SHALL permitir renomear ou excluir qualquer fichário customizado do usuário, tanto pela lista de fichários quanto por dentro do fichário. A exclusão remove o fichário, todas as suas folhas e as imagens enviadas para os espaços.

#### Scenario: Exclusão com confirmação
- **WHEN** o usuário confirma a exclusão de um fichário customizado
- **THEN** o fichário e todas suas folhas são removidos
- **AND** o usuário retorna à lista de fichários

#### Scenario: Confirmação de exclusão protege contra toque acidental
- **WHEN** o usuário aciona "Excluir fichário"
- **THEN** o sistema abre uma confirmação dentro do app informando o nome, a quantidade de folhas e que a ação não pode ser desfeita
- **AND** o foco inicial fica no botão "Cancelar"

#### Scenario: Exclusão não confirmada pelo banco
- **WHEN** o banco não confirma a exclusão
- **THEN** o fichário continua na lista e a confirmação exibe a mensagem de erro

#### Scenario: Imagens dos espaços são removidas
- **WHEN** um fichário com imagens enviadas para os espaços é excluído
- **THEN** essas imagens são removidas do armazenamento depois que o banco confirma a exclusão

### Requirement: Isolamento de dados por usuário
O sistema SHALL garantir que um usuário só acesse seus próprios fichários. Fichários de outros usuários SHALL ser inacessíveis.

#### Scenario: Acesso negado a fichário alheio
- **WHEN** um usuário tenta acessar `/ficharios/:id` de um fichário que não lhe pertence
- **THEN** o sistema exibe tela de não encontrado

### Requirement: Usuário adiciona folhas a qualquer fichário
O sistema SHALL exibir um botão "Adicionar folha" no final de qualquer fichário (incluindo a Pokédex). Ao adicionar, uma nova folha com grade de quadradinhos vazios é inserida no final do fichário, seguindo o formato colunas × linhas definido na criação.

#### Scenario: Adição de folha em fichário customizado
- **WHEN** o usuário clica em "Adicionar folha" em um fichário customizado
- **THEN** uma nova folha com slots vazios é adicionada ao final do fichário
- **AND** a folha aparece imediatamente na visualização

#### Scenario: Adição de folha na Pokédex
- **WHEN** o usuário clica em "Adicionar folha" na Pokédex
- **THEN** uma nova folha com slots vazios é adicionada após a última página existente da Pokédex

#### Scenario: Folha nova segue o formato do fichário
- **WHEN** o usuário adiciona uma folha a um fichário criado com 4 colunas × 3 linhas
- **THEN** a nova folha tem 12 espaços em 4 colunas × 3 linhas

### Requirement: Folha exibe grade de quadradinhos vazios
Cada folha de fichário customizado SHALL exibir uma grade de quadradinhos vazios. Os quadradinhos não exibem fotos nem dados de Pokémon — são slots genéricos.

#### Scenario: Visualização de folha vazia
- **WHEN** o usuário acessa uma folha de um fichário customizado
- **THEN** o sistema exibe uma grade de quadradinhos vazios uniformes

### Requirement: Usuário pode marcar slots como ocupados
O sistema SHALL permitir que o usuário clique em um quadradinho para alternar entre ocupado (marcado) e vazio (desmarcado). O estado SHALL ser persistido no Supabase.

#### Scenario: Marcar slot
- **WHEN** o usuário clica em um quadradinho vazio
- **THEN** o slot é marcado como ocupado (destaque visual)
- **AND** o estado é salvo

#### Scenario: Desmarcar slot
- **WHEN** o usuário clica em um quadradinho marcado como ocupado
- **THEN** o slot volta ao estado vazio
- **AND** o estado é salvo

### Requirement: Usuário pode mesclar quadradinhos adjacentes
O sistema SHALL permitir que o usuário selecione dois ou mais quadradinhos adjacentes de uma folha e os mescle em um slot único maior. O slot mesclado SHALL ocupar visualmente a área combinada dos quadradinhos originais e funcionar como um único slot (marcado/vazio).

#### Scenario: Mesclar dois quadradinhos horizontais
- **WHEN** o usuário seleciona dois quadradinhos adjacentes na mesma linha e confirma a mesclagem
- **THEN** os dois quadradinhos viram um único slot que ocupa o espaço de ambos

#### Scenario: Mesclar bloco 2×2
- **WHEN** o usuário seleciona quatro quadradinhos formando um bloco 2×2 e confirma a mesclagem
- **THEN** os quatro quadradinhos viram um único slot que ocupa o espaço do bloco

#### Scenario: Seleção inválida (não forma retângulo)
- **WHEN** o usuário seleciona quadradinhos que não formam um retângulo contíguo
- **THEN** o sistema não permite a mesclagem e exibe indicação visual da restrição

### Requirement: Usuário pode desmesclar um slot mesclado
O sistema SHALL permitir que o usuário desfaça a mesclagem de um slot mesclado, restaurando os quadradinhos individuais originais. Os quadradinhos restaurados SHALL iniciar no estado vazio.

#### Scenario: Desmesclar slot
- **WHEN** o usuário aciona a opção de desmesclar em um slot mesclado
- **THEN** o slot é dividido de volta nos quadradinhos individuais originais, todos vazios
- **AND** o estado é salvo

### Requirement: Pokédex extra pode ter visibilidade pública ou privada
O fichário oculto `__pokedex_extra__` que armazena as folhas extras da Pokédex padrão SHALL suportar alternância entre público e privado pelo dono, da mesma forma que fichários customizados. O padrão é privado. Quando público, qualquer pessoa com o link pode acessá-lo em modo somente leitura. Cada usuário tem no máximo um fichário `__pokedex_extra__`.

#### Scenario: Usuário altera visibilidade da Pokédex extra para pública
- **WHEN** o usuário clica no botão de visibilidade no cabeçalho da galeria principal
- **THEN** o fichário `__pokedex_extra__` é atualizado para `is_public = true` no Supabase
- **AND** o botão exibe o novo estado (🌐 Público)

#### Scenario: Usuário altera visibilidade da Pokédex extra para privada
- **WHEN** o usuário clica no botão de visibilidade quando o fichário está público
- **THEN** o fichário `__pokedex_extra__` é atualizado para `is_public = false` no Supabase
- **AND** o botão exibe o novo estado (🔒 Privado)

#### Scenario: Link de compartilhamento disponível quando público
- **WHEN** o fichário extra está público
- **THEN** o cabeçalho exibe um botão para copiar o link direto (`/ficharios/:id`)
- **AND** ao clicar, o link é copiado para a área de transferência com feedback visual

#### Scenario: Botão de compartilhamento oculto quando privado
- **WHEN** o fichário extra está privado
- **THEN** o botão de copiar link NÃO é exibido no cabeçalho

#### Scenario: Estado de visibilidade refletido corretamente ao carregar a página
- **WHEN** o usuário carrega o `GalleryPage` ou `MobileGalleryPage`
- **THEN** o botão de visibilidade exibe o estado atual (`is_public`) lido do Supabase

#### Scenario: Visibilidade persiste após recarregar
- **WHEN** o usuário torna a Pokédex pública e recarrega a página
- **THEN** a Pokédex continua pública, pois a mesma cópia do fichário é usada em todas as visitas

#### Scenario: Visitas não criam cópias da Pokédex
- **WHEN** o usuário abre a Pokédex várias vezes, em abas diferentes ou ao mesmo tempo
- **THEN** o sistema reutiliza o fichário `__pokedex_extra__` existente e nunca cria um segundo para o mesmo usuário

### Requirement: Fichários são exibidos como um fichário real
O sistema SHALL exibir as folhas de qualquer fichário com aparência de fichário físico: capa, folhas com fundo de papelão e um bolso plástico atrás de cada espaço. No PC, duas folhas aparecem abertas lado a lado com uma espiral no meio; no celular, uma folha por vez.

#### Scenario: Visualização no PC
- **WHEN** o usuário abre um fichário no modo PC
- **THEN** a folha N aparece à esquerda e a folha N+1 à direita, separadas por uma espiral, e a navegação avança de duas em duas folhas

#### Scenario: Quantidade ímpar de folhas
- **WHEN** a última visualização no PC tem só uma folha
- **THEN** o lado direito mostra uma página em branco marcada como "sem folha"

#### Scenario: Visualização no celular
- **WHEN** o usuário abre um fichário no modo celular
- **THEN** uma folha é exibida por vez, com a mesma capa e bolsos

#### Scenario: Folhas cabem na tela
- **WHEN** o fichário é exibido no PC
- **THEN** o tamanho das cartas se ajusta para as duas folhas caberem na área disponível, sem passar do tamanho real de uma carta

#### Scenario: Excluir folha pela própria página
- **WHEN** o dono aciona "Excluir" embaixo de uma folha vazia
- **THEN** aquela folha é removida; folhas com conteúdo não podem ser excluídas

### Requirement: Mesclagem vale para uma folha por vez
Com duas folhas visíveis, o sistema SHALL restringir a seleção de mesclagem a uma única folha.

#### Scenario: Seleção muda de folha
- **WHEN** o usuário está selecionando espaços para mesclar e clica num espaço da outra folha
- **THEN** a seleção anterior é descartada e recomeça na folha clicada

### Requirement: Lista "Meus Fichários" mostra todos os fichários do usuário
A lista de fichários do usuário SHALL exibir todos os fichários customizados, ocultando apenas os fichários internos cujo nome começa literalmente com `__`.

#### Scenario: Fichário recém-criado continua na lista após recarregar
- **WHEN** o usuário cria um fichário e recarrega a tela de fichários
- **THEN** o fichário aparece na lista "Meus Fichários"

#### Scenario: Fichários internos ficam ocultos
- **WHEN** o usuário possui o fichário interno `__pokedex_extra__`
- **THEN** ele não aparece na lista "Meus Fichários"
