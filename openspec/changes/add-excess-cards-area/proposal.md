# Proposal

## Why

O colecionador tem cartas repetidas (em excesso) que hoje não têm lugar no sistema: a Pokédex guarda uma carta destaque por Pokémon e os fichários representam álbuns organizados. Sem uma área própria, ele não consegue registrar quantas cópias sobram nem mostrar essas cartas para trocar com outras pessoas. Além disso, cada tela tem seu próprio cabeçalho e não existe um jeito único de navegar entre Pokédex, fichários e as demais áreas.

## What Changes

- **Menu de navegação no topo** de todas as telas para quem está logado, com: Pokédex · Fichários · Excesso · busca de cartas, além de perfil, tema e sair. No celular, o menu fica compacto (ícones).
- **Área "Excesso"**: um fichário próprio de cada usuário para as cartas repetidas, criado automaticamente na primeira visita, com o mesmo visual de fichário (capa, duas páginas no PC, uma no celular, bolsos).
- **Cada carta em excesso** guarda os mesmos dados do cadastro — imagem, Pokémon, coleção, idioma, raridade e notas — e a **quantidade** de cópias; a quantidade aparece no espaço como "×N".
- Preenchimento pelos mesmos meios dos fichários: busca TCGdex com seletor de idioma, câmera e envio de imagem.
- **Público ou privado** com link de compartilhamento, como os fichários; o Excesso público aparece na aba Explorar como "Excesso de <nome do dono>".
- O Excesso não pode ser renomeado nem excluído (é a área padrão do usuário).

## Capabilities

### New Capabilities

- `collections/excess-cards`: área de cartas em excesso do usuário — criação automática, visual de fichário, dados da carta com quantidade, visibilidade e compartilhamento
- `app-navigation`: menu de navegação fixo no topo das telas logadas, com acesso a Pokédex, Fichários, Excesso, busca e conta

### Modified Capabilities

- `collections/public-discovery`: a aba Explorar passa a listar também o Excesso público dos usuários

## Impact

- **Frontend**: nova moldura de layout com o menu (`AppShell`/`TopNav`) envolvendo as rotas; páginas trocam `h-screen`/`min-h-screen` pela altura da moldura e removem do próprio cabeçalho os itens que vão para o menu (busca, avatar, tema, sair); nova rota `/excesso`; `FicharioDetailPage` passa a aceitar o id por propriedade, exibe nome amigável para fichários internos, esconde renomear/excluir neles e mostra quantidade e Pokémon no `SlotModal` quando é o Excesso; `lib/ficharios.js` ganha uma busca/criação genérica de fichário interno
- **Supabase**: índice único `(user_id) where name = '__excesso__'` (uma área de Excesso por usuário); nenhuma coluna nova — quantidade e Pokémon ficam no `slots` jsonb da folha
- **Sem quebra**: fichários existentes e a Pokédex continuam iguais; `quantity` ausente é tratado como 1
