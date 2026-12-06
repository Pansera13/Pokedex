# Spec Delta

## Purpose

Permite que usuários autenticados criem e gerenciem fichários (álbuns/binders) personalizados de colecionáveis, além do fichário padrão da Pokédex. Cada fichário é composto por folhas com grades de quadradinhos vazios que o usuário preenche conforme sua coleção física.

## ADDED Requirements

### Requirement: Pokédex é o fichário padrão sempre visível
O sistema SHALL exibir a Pokédex como fichário padrão na tela de fichários. A Pokédex não pode ser excluída nem renomeada pelo usuário.

#### Scenario: Acesso à tela de fichários
- **WHEN** o usuário autenticado acessa a tela principal
- **THEN** a Pokédex aparece em destaque como fichário padrão
- **AND** os fichários customizados do usuário aparecem abaixo

### Requirement: Usuário pode criar um fichário customizado
O sistema SHALL exibir uma tela de criação com dois campos: nome (obrigatório) e visibilidade (público ou privado, padrão privado). O fichário inicia sem nenhuma folha.

#### Scenario: Criação bem-sucedida
- **WHEN** o usuário preenche o nome, escolhe a visibilidade e confirma
- **THEN** o fichário é criado vazio com a visibilidade escolhida e aparece na lista do usuário

#### Scenario: Nome vazio
- **WHEN** o usuário tenta criar um fichário sem informar o nome
- **THEN** o sistema exibe erro e não cria o fichário

### Requirement: Fichário público pode ser visualizado por outros usuários autenticados
Um fichário com visibilidade **pública** SHALL ser acessível (somente leitura) por qualquer usuário autenticado que conheça o link. Fichários **privados** SHALL ser acessíveis somente pelo dono.

#### Scenario: Acesso de outro usuário a fichário público
- **WHEN** um usuário autenticado acessa `/ficharios/:id` de um fichário público de outro usuário
- **THEN** o sistema exibe o fichário em modo somente leitura (sem botões de editar, adicionar folha ou mesclar slots)

#### Scenario: Acesso de outro usuário a fichário privado
- **WHEN** um usuário autenticado acessa `/ficharios/:id` de um fichário privado de outro usuário
- **THEN** o sistema exibe tela de não encontrado

#### Scenario: Usuário altera visibilidade do próprio fichário
- **WHEN** o dono do fichário altera a visibilidade de público para privado (ou vice-versa)
- **THEN** a alteração é salva e o acesso passa a seguir a nova regra imediatamente

### Requirement: Usuário pode renomear ou excluir fichários customizados
O sistema SHALL permitir renomear ou excluir qualquer fichário customizado do usuário. A exclusão remove o fichário e todas as suas folhas.

#### Scenario: Exclusão com confirmação
- **WHEN** o usuário confirma a exclusão de um fichário customizado
- **THEN** o fichário e todas suas folhas são removidos
- **AND** o usuário retorna à lista de fichários

### Requirement: Isolamento de dados por usuário
O sistema SHALL garantir que um usuário só acesse seus próprios fichários. Fichários de outros usuários SHALL ser inacessíveis.

#### Scenario: Acesso negado a fichário alheio
- **WHEN** um usuário tenta acessar `/ficharios/:id` de um fichário que não lhe pertence
- **THEN** o sistema exibe tela de não encontrado

## ADDED Requirements

### Requirement: Usuário adiciona folhas a qualquer fichário
O sistema SHALL exibir um botão "Adicionar folha" no final de qualquer fichário (incluindo a Pokédex). Ao adicionar, uma nova folha com grade de quadradinhos vazios é inserida no final do fichário.

#### Scenario: Adição de folha em fichário customizado
- **WHEN** o usuário clica em "Adicionar folha" em um fichário customizado
- **THEN** uma nova folha com slots vazios é adicionada ao final do fichário
- **AND** a folha aparece imediatamente na visualização

#### Scenario: Adição de folha na Pokédex
- **WHEN** o usuário clica em "Adicionar folha" na Pokédex
- **THEN** uma nova folha com slots vazios é adicionada após a última página existente da Pokédex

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
