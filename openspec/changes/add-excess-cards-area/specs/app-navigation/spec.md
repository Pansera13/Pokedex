# Spec Delta

## Purpose

Oferece um menu de navegação único, fixo no topo das telas para quem está logado, que leva às áreas principais (Pokédex, Fichários, Excesso), à busca de cartas e às opções da conta.

## ADDED Requirements

### Requirement: Menu de navegação fixo no topo das telas logadas
O sistema SHALL exibir, no topo de todas as telas acessadas por um usuário logado, um menu com os itens Pokédex, Fichários e Excesso, a busca de cartas e as opções de conta (perfil, tema e sair). O menu permanece visível enquanto o conteúdo da tela rola.

#### Scenario: Menu presente nas telas logadas
- **WHEN** o usuário logado está em qualquer tela (Pokédex, fichários, um fichário, Excesso, carta de um Pokémon, perfil)
- **THEN** o menu aparece no topo com Pokédex, Fichários, Excesso, a busca e as opções de conta

#### Scenario: Navegar para o Excesso
- **WHEN** o usuário clica em "Excesso" no menu
- **THEN** o sistema abre a área de Excesso do usuário

#### Scenario: Item da área atual destacado
- **WHEN** o usuário está em uma das áreas do menu
- **THEN** o item correspondente aparece destacado

#### Scenario: Menu respeita o modo PC ou celular
- **WHEN** o usuário está no modo celular e clica em "Pokédex" ou "Fichários"
- **THEN** o sistema abre a versão celular daquela área; no modo PC, a versão PC

### Requirement: Busca de cartas acessível pelo menu
A busca de cartas por nome ou número SHALL estar disponível no menu, com o mesmo comportamento da busca existente (resultados da TCGdex e seletor de idioma).

#### Scenario: Buscar pelo menu
- **WHEN** o usuário aciona a busca no menu e digita o nome de uma carta
- **THEN** o sistema exibe os resultados da TCGdex e, ao escolher um idioma, abre o cadastro daquela carta no Pokémon correspondente

#### Scenario: Buscar pelo menu dentro do Excesso
- **WHEN** o dono está no próprio Excesso, busca uma carta pelo menu e escolhe um idioma
- **THEN** o sistema permanece no Excesso e abre o primeiro espaço vazio já preenchido com a carta (criando uma folha se não houver espaço), para ajustar a quantidade e salvar
- **AND** cartas que não são de Pokémon também podem ser adicionadas

### Requirement: Menu compacto no celular
Em telas estreitas, o menu SHALL ocupar uma única linha compacta, usando ícones com rótulo acessível, sem gerar rolagem horizontal.

#### Scenario: Tela de celular
- **WHEN** a tela tem largura de celular
- **THEN** o menu mostra os itens como ícones em uma linha, cada um com nome acessível para leitores de tela, e cabe na largura da tela

### Requirement: Visitantes sem login não veem o menu
Telas públicas abertas sem login SHALL ser exibidas sem o menu de navegação.

#### Scenario: Visitante abre fichário público
- **WHEN** um visitante não logado abre o link de um fichário ou Excesso público
- **THEN** a tela aparece sem o menu de navegação
