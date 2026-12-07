# Proposal

## Why

Colecionadores de Pokemon TCG precisam de uma forma prática de catalogar suas cartas, registrando detalhes como coleção, idioma e imagem de cada carta que possuem. Sem uma ferramenta dedicada, é difícil saber quais dos 1025 Pokemon já têm cartas registradas e qual o estado da coleção.

## What Changes

- Novo site web com uma galeria de todos os 1025 Pokemon da Pokedex
- Cada Pokemon pode ter uma carta registrada manualmente pelo usuário, com imagem, idioma, coleção e outros detalhes
- Filtros de galeria permitem localizar Pokemon por número, região, coleção e status de registro (tem carta / não tem carta)
- Imagens das cartas armazenadas no Supabase Storage
- Dados das cartas persistidos no Supabase Database

## Capabilities

### New Capabilities

- `pokemon-gallery`: Exibe todos os 1025 Pokemon em grade com nome e número da Pokédex; é a tela principal do site
- `card-registration`: Permite ao usuário registrar e editar manualmente os detalhes de uma carta TCG de um Pokemon (imagem, idioma, coleção, e outros campos), com navegação de volta para a galeria
- `collection-filters`: Painel de filtros para a galeria que permite combinar critérios: intervalo/número de Pokédex, região, coleção e status de registro (registrado / não registrado)
- `card-search`: Busca cartas na API TCGdex por nome ou número (sem chave de API), exibe resultados em modal e, ao selecionar uma carta, navega para a tela do Pokemon com o formulário pré-preenchido com os dados da carta

### Modified Capabilities

<!-- Nenhuma — projeto greenfield -->

## Impact

- **Novo projeto**: nenhuma dependência de código existente
- **Supabase**: banco de dados (tabela de cartas registradas) e storage (imagens das cartas)
- **Stack**: aplicação web; stack a definir em design.md
- **Dados externos**: lista dos 1025 Pokemon (nome + número) obtida via PokéAPI ou arquivo estático; dados de cartas TCG obtidos via TCGdex API (gratuita, sem chave)
