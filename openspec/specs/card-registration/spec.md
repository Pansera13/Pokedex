# card-registration Specification

## Purpose
Permite ao usuário registrar e editar manualmente os detalhes de uma carta TCG de um Pokemon, incluindo imagem da carta, idioma, coleção e outros campos relevantes, com persistência no Supabase.

## Requirements

### Requirement: Formulário de registro de carta
O sistema SHALL apresentar um formulário com os seguintes campos editáveis para cada carta: imagem da carta (upload), coleção, idioma (Japonês, PT-BR, Coreano, Inglês, outros) e notas adicionais.

#### Scenario: Registro de nova carta
- **WHEN** o usuário preenche os campos e confirma o registro
- **THEN** o sistema persiste os dados no Supabase e exibe confirmação de sucesso

#### Scenario: Campo de idioma com opções predefinidas
- **WHEN** o usuário acessa o campo de idioma
- **THEN** o sistema exibe as opções: Japonês, PT-BR, Coreano, Inglês, Outros

### Requirement: Upload de imagem da carta para Supabase Storage
O sistema SHALL permitir que o usuário faça upload de uma imagem da carta, que será armazenada no Supabase Storage e exibida na galeria e no formulário.

#### Scenario: Upload de imagem bem-sucedido
- **WHEN** o usuário seleciona uma imagem e confirma o upload
- **THEN** a imagem é armazenada no Supabase Storage e o URL é salvo no registro da carta

#### Scenario: Imagem exibida após registro
- **WHEN** uma carta com imagem registrada é visualizada
- **THEN** a imagem da carta é exibida no lugar da imagem padrão do Pokemon

### Requirement: Edição de carta existente
O sistema SHALL permitir atualizar qualquer campo de uma carta já registrada, incluindo substituição da imagem.

#### Scenario: Atualização de dados da carta
- **WHEN** o usuário altera campos de uma carta existente e confirma
- **THEN** o sistema atualiza o registro no Supabase com os novos dados

#### Scenario: Substituição de imagem
- **WHEN** o usuário faz upload de uma nova imagem para uma carta existente
- **THEN** a imagem anterior é substituída pela nova no Supabase Storage e no registro

### Requirement: Múltiplas cartas por Pokemon
O sistema SHALL permitir registrar mais de uma carta TCG para o mesmo Pokemon; cada carta é um registro independente.

#### Scenario: Adição de segunda carta
- **WHEN** o usuário acessa a tela de detalhes de um Pokemon que já tem carta registrada
- **THEN** o sistema exibe a lista de cartas existentes e um botão "Adicionar carta" para registrar uma nova

### Requirement: Campo de raridade da carta
O sistema SHALL incluir um campo de raridade no formulário com as opções: Comum, Incomum, Rara, Rara Holo, Ultra Rara, Rara Secreta.

#### Scenario: Seleção de raridade
- **WHEN** o usuário acessa o campo de raridade
- **THEN** o sistema exibe as opções: Comum, Incomum, Rara, Rara Holo, Ultra Rara, Rara Secreta

### Requirement: Pré-preenchimento do formulário via prefill
O sistema SHALL aceitar uma prop `initial` no CardForm que define valores padrão para os campos quando não há `card` em edição; os valores de `initial` têm prioridade inferior ao `card` existente mas superior ao campo vazio.

#### Scenario: Formulário aberto com prefill
- **WHEN** o usuário chega na tela de detalhes vindo da busca de cartas com dados de prefill
- **THEN** o formulário abre automaticamente com os campos preenchidos com os dados de prefill (imagem, coleção, raridade, idioma, notas)

#### Scenario: Formulário aberto manualmente (sem prefill)
- **WHEN** o usuário clica em "+ Adicionar carta" sem vir da busca
- **THEN** o formulário abre com todos os campos vazios

#### Scenario: Cancelar formulário com prefill limpa o estado
- **WHEN** o usuário cancela o formulário que foi aberto com prefill
- **THEN** o estado de prefill é limpo e um novo "+ Adicionar carta" abrirá o formulário vazio

### Requirement: Carta destaque exibida na galeria
O sistema SHALL permitir que o usuário marque uma carta como destaque; essa é a única carta exibida na galeria principal para aquele Pokemon.

#### Scenario: Marcar carta como destaque
- **WHEN** o usuário marca uma carta como destaque
- **THEN** o sistema define essa carta como destaque e remove o destaque de todas as outras cartas do mesmo Pokemon

#### Scenario: Primeira carta vira destaque automaticamente
- **WHEN** o usuário registra a primeira carta de um Pokemon
- **THEN** o sistema a define automaticamente como destaque

#### Scenario: Galeria exibe imagem da carta destaque
- **WHEN** um Pokemon possui uma ou mais cartas registradas
- **THEN** a galeria principal exibe a imagem da carta marcada como destaque
