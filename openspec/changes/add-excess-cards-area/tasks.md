# Tasks

## 1. Banco de dados

- [x] 1.1 Criar índice único parcial `ficharios_one_excesso_per_user` em `(user_id) where name = '__excesso__'` (migração; se a permissão for recusada, entregar o SQL ao usuário)

## 2. Fichário interno genérico

- [x] 2.1 Em `lib/ficharios.js`, generalizar `getOrCreatePokedexExtra` para `getOrCreateInternal(userId, name, { cols, rows })` mantendo cópia mais antiga, chamada compartilhada e nova busca em colisão; exportar `EXCESSO = '__excesso__'` e `INTERNAL_LABELS`
- [x] 2.2 Pokédex PC e celular passam a usar `getOrCreateInternal(userId, POKEDEX_EXTRA)`; conferir que a Pokédex continua abrindo a mesma cópia

## 3. Tela do Excesso

- [x] 3.1 `FicharioDetailPage` aceita `ficharioId` por propriedade (cai para o id da URL)
- [x] 3.2 Título com nome amigável para internos; sem renomear e sem "Excluir fichário" quando o nome é interno; visitante vê "Excesso de <dono>" quando o nome do dono está disponível
- [x] 3.3 Nova página `ExcessoPage` em `/excesso` (protegida por login): busca/cria `__excesso__` (3×3) e renderiza a tela do fichário; estado de erro com "Tentar de novo"
- [x] 3.4 `SlotModal` com `isExcess`: campo Quantidade (1–99, padrão 1, validação antes de salvar) e campo Pokémon (datalist com os 1025 nomes, preenchido pela busca TCGdex e pela câmera)
- [x] 3.5 Selo "×N" no canto do espaço quando `quantity > 1`, visível também em modo somente leitura

## 4. Menu de navegação

- [x] 4.1 Criar `AppShell` (altura `100dvh`, `TopNav` só com sessão, `main` com `flex-1 min-h-0 overflow-auto`) e envolver as rotas em `App.jsx`
- [x] 4.2 Criar `TopNav`: Pokédex · Fichários · Excesso · busca (`CardSearch` modo cabeçalho) · avatar · tema · sair; item ativo destacado; links preservam o modo PC/celular; versão compacta com ícones e `aria-label` no celular
- [x] 4.3 Ajustar páginas para a moldura: `h-screen`→`h-full`, `min-h-screen`→`min-h-full`; remover dos cabeçalhos a busca no modo cabeçalho, avatar, tema e sair que passaram para o menu

## 5. Explorar

- [x] 5.1 Consulta pública exclui só `__pokedex_extra__` e exibe `__excesso__` como "Excesso de cartas"

## 6. Documentação

- [x] 6.1 Atualizar `CLAUDE.md` e `docs/CODEMAPS` (rota `/excesso`, `AppShell`/`TopNav`, campos `quantity`/`pokemon_id` no slot)

## 7. Verificação

- [x] 7.1 `npm run build` sem erros
- [x] 7.2 No navegador (logado): menu em todas as telas, item ativo, modo celular sem rolagem horizontal
- [x] 7.3 Excesso: primeira visita cria a área; recarregar abre a mesma; adicionar folha, cadastrar carta pela TCGdex com quantidade 3, ver "×3", reabrir e conferir dados; quantidade inválida bloqueada
- [x] 7.4 Excesso público: link abre sem login em somente leitura com quantidades; aparece no Explorar; privado some do Explorar e do link
- [x] 7.5 Pokédex e fichário ainda ajustam o tamanho das cartas à área abaixo do menu
- [x] 7.7 Bug: busca do menu dentro do Excesso levava à Pokédex — agora a tela registra um destino (`CardSearchTarget`) e a carta vai para o primeiro espaço vazio do Excesso; fora dele continua abrindo o cadastro da Pokédex
- [x] 7.6 Revisão com `/ecc:react-review` e limpeza dos dados de teste
