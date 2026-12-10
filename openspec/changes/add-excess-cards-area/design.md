# Design

## Context

- Cada tela tem cabeçalho próprio e controla a altura com `h-screen` (Pokédex PC, fichário no PC) ou `min-h-screen` (demais). Busca de cartas, avatar, tema e "Sair" aparecem repetidos em alguns cabeçalhos.
- Já existe o padrão de fichário interno: `__pokedex_extra__`, buscado/criado por `getOrCreatePokedexExtra` (pega a cópia mais antiga e compartilha a chamada em andamento) e protegido por índice único parcial por usuário.
- `FicharioDetailPage` já entrega tudo que o Excesso precisa (Binder, folhas, mesclagem, `SlotModal` com TCGdex e câmera, visibilidade com `ConfirmDialog`, link, leitura sem login), mas lê o id da URL e mostra o nome cru do fichário.
- Espaços (`folhas.slots`) são jsonb: campos novos não exigem migração.

## Goals / Non-Goals

**Goals:**
- Reaproveitar a tela de fichário para o Excesso, sem duplicar código.
- Um menu único que substitua os itens repetidos dos cabeçalhos, sem quebrar o ajuste de altura das telas que calculam o tamanho das cartas.

**Non-Goals:**
- Troca/negociação entre usuários (mensagens, ofertas) — o Excesso só é exibido e compartilhado.
- Somar automaticamente quantidades entre espaços ou ligar o Excesso à Pokédex (ex.: "tenho 1 na Pokédex + 3 no Excesso").
- Busca/filtro dentro do Excesso.

## Decisions

**1. Excesso é um fichário interno `__excesso__`.** Rota `/excesso` busca/cria o fichário e renderiza `FicharioDetailPage` com o id por propriedade. Alternativa descartada: tabela `excess_cards` própria — exigiria refazer tela, RLS, visibilidade e link.

**2. Busca/criação genérica de fichário interno.** `getOrCreatePokedexExtra` vira `getOrCreateInternal(userId, name, { cols, rows })`, mantendo o comportamento (mais antigo, chamada compartilhada, nova busca se o insert colidir). Pokédex passa a chamar a versão genérica. No banco, índice único parcial `(user_id) where name = '__excesso__'`, como o da Pokédex.

**3. Nome amigável e proteção dos internos.** Mapa `INTERNAL_LABELS = { __excesso__: 'Excesso', __pokedex_extra__: 'Pokédex (folhas extras)' }` usado no título. Para nomes internos, o título não é editável e o botão "Excluir fichário" não aparece. Visitante vê "Excesso de <nome do dono>" (nome via `profiles`, já legível por logados; para visitante sem login, cai para "Excesso").

**4. Quantidade e Pokémon no espaço.** `slot.quantity` (1–99, ausente = 1) e `slot.pokemon_id` (opcional). O `SlotModal` recebe `isExcess` e só então mostra os campos "Quantidade" (validado antes de salvar) e "Pokémon" (input com `datalist` dos 1025 nomes de `pokemon.json`; preenchido pelo `pokemonId` que `getCardDetails`/câmera já devolvem). O selo "×N" é desenhado no canto do espaço quando `quantity > 1`. Fichários comuns ignoram esses campos.

**5. Menu em uma moldura de layout.** `AppShell` envolve as rotas: coluna de altura `100dvh` com `TopNav` (só quando há sessão) e `<main className="flex-1 min-h-0 overflow-auto">`. Páginas trocam `h-screen` por `h-full` e `min-h-screen` por `min-h-full`, para o cálculo de tamanho das cartas usar a altura abaixo do menu. Itens que migram para o menu (busca no modo cabeçalho, avatar, tema, sair) saem dos cabeçalhos das páginas; cada página mantém só seus controles próprios (voltar, título, visibilidade, filtros). Alternativa descartada: menu `position: fixed` sobreposto — esconderia o topo de cada tela e quebraria o ajuste de altura.

**6. Modo PC/celular no menu.** O menu lê o modo atual (`?mode=` ou rota `/mobile`) e monta os links com o mesmo modo; o padrão é PC. No celular, rótulos viram ícones com `aria-label`.

**7. Explorar.** A consulta pública troca o filtro de internos por "não é `__pokedex_extra__`" e exibe `__excesso__` como "Excesso de cartas". A busca por nome continua funcionando porque "excesso" está contido no nome interno.

## Risks / Trade-offs

- **[Moldura altera todas as telas]** → mudança mecânica (`h-screen`→`h-full`, `min-h-screen`→`min-h-full`) e verificação tela a tela no navegador, inclusive o ajuste das cartas da Pokédex e do fichário.
- **[Índice único depende de migração]** → se o pedido de permissão do banco for recusado, o SQL é entregue para rodar no painel; sem ele, a busca pela cópia mais antiga já evita duplicatas no uso normal.
- **[Quantidade fica no jsonb]** → não há consulta agregada por quantidade no banco; aceitável, pois não é objetivo (Non-Goals).
- **[Nome do dono para visitante sem login]** → `profiles` só é legível por logados; o visitante vê apenas "Excesso".
