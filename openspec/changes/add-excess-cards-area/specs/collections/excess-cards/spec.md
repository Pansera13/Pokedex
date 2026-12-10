# Spec Delta

## Purpose

Dá a cada usuário uma área própria para registrar as cartas que tem em excesso (repetidas), com a quantidade de cópias, no mesmo visual de fichário, e permite compartilhá-la para trocas.

## ADDED Requirements

### Requirement: Cada usuário tem uma área de Excesso criada automaticamente
O sistema SHALL criar a área de Excesso do usuário na primeira vez que ele a abre, sem nenhuma etapa de criação. Cada usuário tem no máximo uma área de Excesso, que começa privada, com folhas de 3 colunas × 3 linhas e sem nenhuma folha.

#### Scenario: Primeira visita
- **WHEN** o usuário abre "Excesso" pela primeira vez
- **THEN** a área é criada vazia e privada e o usuário já vê a tela do Excesso com o botão para adicionar folha

#### Scenario: Visitas seguintes
- **WHEN** o usuário abre "Excesso" de novo, em outra aba ou em outro aparelho
- **THEN** o sistema abre a mesma área, com as folhas e cartas já cadastradas, sem criar uma segunda

### Requirement: Excesso usa o visual e as ações de fichário
A área de Excesso SHALL ser exibida e editada como um fichário: capa, duas folhas lado a lado no PC e uma no celular, bolsos, adicionar e excluir folha, mesclar e desmesclar espaços. O título exibido é "Excesso".

#### Scenario: Visualização no PC
- **WHEN** o usuário abre o Excesso no PC com duas ou mais folhas
- **THEN** duas folhas aparecem abertas lado a lado, com a mesma navegação dos fichários

#### Scenario: Título amigável
- **WHEN** o Excesso é exibido para o dono ou para um visitante
- **THEN** o título mostrado é "Excesso" (ou "Excesso de <nome do dono>" para visitantes), nunca o nome interno

#### Scenario: Excesso não pode ser renomeado nem excluído
- **WHEN** o dono abre o Excesso
- **THEN** o título não é editável e não existe a opção "Excluir fichário"

### Requirement: Carta em excesso guarda os dados do cadastro e a quantidade
Cada espaço preenchido do Excesso SHALL guardar imagem, Pokémon, coleção, idioma, raridade, notas e a quantidade de cópias (número inteiro de 1 a 99, padrão 1).

#### Scenario: Cadastrar carta com quantidade
- **WHEN** o dono preenche um espaço com uma carta, informa quantidade 3 e salva
- **THEN** o espaço passa a exibir a carta com o selo "×3"
- **AND** ao reabrir o espaço, todos os dados e a quantidade 3 aparecem preenchidos

#### Scenario: Quantidade 1 não exibe selo
- **WHEN** um espaço tem quantidade 1 (ou sem quantidade registrada)
- **THEN** o espaço mostra só a carta, sem selo de quantidade

#### Scenario: Quantidade inválida
- **WHEN** o dono informa quantidade menor que 1, maior que 99 ou não numérica
- **THEN** o sistema não salva e indica o intervalo permitido

#### Scenario: Pokémon preenchido pela busca
- **WHEN** o dono escolhe uma carta pela busca TCGdex ou pela câmera
- **THEN** imagem, coleção, idioma, raridade, notas e o Pokémon da carta são preenchidos automaticamente; a quantidade fica em 1

#### Scenario: Pokémon escolhido manualmente
- **WHEN** a carta não identifica um Pokémon ou o dono quer corrigir
- **THEN** o dono pode escolher o Pokémon pelo nome entre os 1025 da Pokédex, ou deixar em branco

### Requirement: Excesso pode ser público ou privado
O dono SHALL poder alternar o Excesso entre público e privado, com confirmação, da mesma forma que os fichários. Quando público, qualquer pessoa com o link vê o Excesso em modo somente leitura, incluindo as quantidades.

#### Scenario: Tornar público e compartilhar
- **WHEN** o dono torna o Excesso público
- **THEN** a alteração fica gravada e aparece o botão para copiar o link

#### Scenario: Visitante vê o Excesso público
- **WHEN** alguém, logado ou não, abre o link de um Excesso público
- **THEN** vê as folhas, as cartas e as quantidades em modo somente leitura

#### Scenario: Excesso privado não é acessível
- **WHEN** alguém que não é o dono abre o link de um Excesso privado
- **THEN** o sistema exibe tela de não encontrado
