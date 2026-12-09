# pokemon-gallery Specification

## Purpose
Exibe todos os 1025 Pokemon da Pokédex em uma grade navegável, mostrando imagem padrão, nome e número de cada um, servindo como ponto de entrada para o gerenciamento da coleção TCG.

## Requirements

### Requirement: Galeria exibe todos os 1025 Pokemon
O sistema SHALL apresentar todos os 1025 Pokemon em uma grade paginada ou de rolagem contínua, cada item mostrando imagem, nome e número da Pokédex.

#### Scenario: Galeria carregada com sucesso
- **WHEN** o usuário acessa a página principal
- **THEN** todos os 1025 Pokemon são exibidos em grade com imagem, nome e número da Pokédex

#### Scenario: Indicação visual de carta registrada
- **WHEN** um Pokemon possui uma carta TCG registrada pelo usuário
- **THEN** seu card na galeria exibe um indicador visual diferenciando-o dos Pokemon sem carta registrada

### Requirement: Placeholder de carta para Pokemon sem registro
O sistema SHALL exibir a imagem de placeholder do arquivo "Free Pokémon Placeholder Card Generator" para todo Pokemon que não possua carta TCG registrada pelo usuário.

#### Scenario: Pokemon sem carta exibe placeholder
- **WHEN** o usuário visualiza na galeria um Pokemon que não tem carta registrada
- **THEN** o sistema exibe a imagem de placeholder correspondente àquele Pokemon (armazenada no Supabase Storage)

#### Scenario: Placeholder substituído por carta registrada
- **WHEN** o usuário registra uma carta para um Pokemon que exibia placeholder
- **THEN** a imagem da galeria passa a mostrar a imagem da carta registrada (carta destaque)

### Requirement: Navegação para detalhes do Pokemon
O sistema SHALL permitir que o usuário clique em qualquer Pokemon da galeria para acessar a tela de registro/edição de carta.

#### Scenario: Clique em Pokemon sem carta registrada
- **WHEN** o usuário clica em um Pokemon que não tem carta registrada
- **THEN** o sistema abre a tela de registro de carta para aquele Pokemon com todos os campos vazios

#### Scenario: Clique em Pokemon com carta registrada
- **WHEN** o usuário clica em um Pokemon que já tem carta registrada
- **THEN** o sistema abre a tela de edição de carta com os dados existentes preenchidos

### Requirement: Retorno à galeria após edição
O sistema SHALL prover um botão de voltar na tela de detalhes que retorna o usuário à galeria no estado anterior (posição de rolagem e filtros preservados).

#### Scenario: Botão de voltar acionado
- **WHEN** o usuário clica no botão de voltar na tela de detalhes
- **THEN** o sistema retorna à galeria principal com os filtros e posição de rolagem preservados

### Requirement: Pokédex é exibida como fichário de duas páginas
A galeria da Pokédex SHALL ser exibida com aparência de fichário físico (capa, folhas e bolsos). O formato colunas × linhas configurado pelo usuário vale para cada página. No PC, cada visualização mostra duas páginas lado a lado; no celular, uma página.

#### Scenario: Duas páginas por visualização no PC
- **WHEN** o usuário usa 4 colunas × 3 linhas na Pokédex PC
- **THEN** a página da esquerda mostra 12 Pokémon, a da direita os 12 seguintes, e a navegação avança 24 Pokémon por vez

#### Scenario: Página incompleta
- **WHEN** a última página tem menos Pokémon que o formato comporta
- **THEN** os espaços restantes aparecem como bolsos vazios

#### Scenario: Cartas se ajustam ao espaço disponível
- **WHEN** o usuário aumenta colunas ou linhas na Pokédex PC
- **THEN** as cartas diminuem para as duas páginas caberem na área disponível, sem passar do tamanho real de uma carta

#### Scenario: Uma página no celular
- **WHEN** o usuário abre a Pokédex no modo celular
- **THEN** uma página é exibida por vez, com a largura das cartas ajustada à tela
