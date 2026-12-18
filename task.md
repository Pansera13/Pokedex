# Pokédex TCG — estado do projeto

## Agora

**18/12/2026 · Retomada pelo Claude** — A branch `docs/entrega-claude-2026-12-18` parte de `a67f436`. O código do aplicativo permanece igual ao de `fb55c87`. O [guia de continuidade](docs/README.md) reúne os mapas, os testes e os scripts SQL. O [inventário de assets](assets/README.md) acompanha os dois modelos GLB e a referência em PNG.

**Onde paramos** — A última funcionalidade publicada permite ajustar as cópias de uma carta por deck. A conferência ignora a Pokédex, inclusive as folhas extras. A indicação de falta pode ser correta mesmo quando o usuário tem a carta na Pokédex. A quantidade manual registra cópias disponíveis para aquele deck sem mover cartas. A lista de 60 cartas e a disponibilidade física são dados diferentes.

**Última publicação conferida em 16/12** — [Pokédex TCG](https://pokedex20-two.vercel.app/) recebeu `fb55c87` de `feat/origens-cartas-deck` na Vercel (`dpl_DbnBgdeQBZaLCtnUGTxKBnEcZEkH`). As migrações [physical_cards.sql](docs/sql/physical_cards.sql) e [deck_card_sources.sql](docs/sql/deck_card_sources.sql) foram aplicadas no Supabase de produção. Não reaplique esses scripts. Confira a base antes de publicar, pois a main local estava atrás dessa entrega.

**Próximo passo** — Em ambiente de teste, validar com duas contas e dois dispositivos a persistência de “Ajustar cópias” e o isolamento dos dados de compra. Siga o [roteiro](docs/README.md#validacao). Abra uma branch por alteração e conclua os testes antes de iniciar a próxima.

**Excesso** — o último lote conferido em 15/12 tinha 219 cartas em 108 espaços. É um registro histórico. Confira o saldo atual antes de novos lotes e some cópias da mesma edição no espaço existente.

## O que o jogo tem

A Pokédex TCG é um gerenciador de coleção de cartas. A interface em português tem versões para PC e celular.

| Área | O que está implementado |
| --- | --- |
| Início | Resumo, seis cartas datadas mais recentes, atalhos e modo automático ou manual |
| Galerias | Filtros por nome, tipo, geração, raridade e idioma combinados aos anteriores |
| Cartas físicas | Estado, gradeação, preço pago, data e resultado estimado por cópia |
| Montagem de decks | Quantidade solta, seleção de origens, total em falta e envio para desejos |
| Pokédex | 1.025 Pokémon, carta em destaque por espécie, busca na TCGdex, câmera e leitura por OCR |
| Organização | Fichários personalizados, folhas extras, Excesso com quantidades e decks com avisos de composição |
| Progresso | Preços em reais, estatísticas, medalhas, lista de desejos e acompanhamento de cartas oficiais e secretas por coleção |
| Comunidade | Perfis públicos, Explorar, curtidas, comentários e trocas com confirmação das duas partes |
| Sincronização | Consultas periódicas nas telas participantes, pausa durante edição e avisos entre abas |

O [inventário](assets/README.md) registra os arquivos 3D disponíveis para referência. A cópia dos modelos não altera o visual do aplicativo.

## O que falta validar

- [x] Conferir a publicação de fb55c87 e a presença de “Ajustar cópias” no site.
- [ ] Confirmar que as cópias soltas e origens persistem por usuário e deck e que compras ficam visíveis apenas para o dono.
- [ ] Testar PC e celular com a mesma conta e depois com outra conta pública. Conferir se cada galeria mostra apenas as próprias cartas.
- [ ] Repetir o teste de edição em fichários e decks, incluindo uma gravação enquanto outra aba está aberta.
- [ ] Conferir se os modelos recuperados são as versões finais e se as cartas atravessam a tampa durante o fechamento.

**Limites conhecidos da atualização automática** — o último teste registrado deixou de fora as folhas extras da Pokédex, as sugestões de trocas, o Explorar e o nome do fichário aberto. As propostas de troca já são atualizadas. Confirmar o escopo antes de ampliar a funcionalidade.

## Passagens

### 18/12/2026 — documentação e materiais para o Claude

Atualizamos as instruções, o estado do projeto e os guias. O pacote inclui os dois GLB e o PNG originais. A conferência estrutural identificou as animações dos modelos. A validação visual da tampa continua pendente.

O código local passou nos 15 testes Node e no build de produção com `--configLoader runner`. O Vite apontou o pacote principal de 893,84 kB acima do limite de aviso de 500 kB. Nesta entrega não houve mudança de código, gravação no banco, publicação ou merge na main.

### Após a publicação de 16/12 — montagem de decks

Uma lista parcialmente removida foi recuperada a partir de uma captura enviada pelo usuário. A operação restaurou a composição do deck sem alterar o estoque. A aplicação ainda não guarda versões anteriores da lista. Antes de editar uma lista real, confira a versão atual e guarde uma cópia das quantidades e edições. Sugestões de estratégia não autorizam alterações nos registros.


### 16/12/2026 — cópias soltas e origens do deck

A branch `feat/origens-cartas-deck` partiu de `ee4db3a`. A tentativa anterior de migração não havia criado a tabela. Aplicamos `deck_card_sources`, confirmamos RLS ativa e acesso anônimo bloqueado e publicamos `fb55c87`. O domínio serviu o novo pacote e a tela de login.

Só o Excesso começa marcado. O usuário pode selecionar espaços ou desmarcar qualquer um e somar cópias soltas. As escolhas são privadas por pessoa, deck e edição. A Pokédex e suas folhas extras ficam fora. O total e os desejos acompanham o saldo sem movimentar cartas.

Passaram 15 testes Node, build com aviso de tamanho, cinco roteiros Chromium com respostas simuladas e teste local em PostgreSQL 18 com duas contas fictícias. Também testamos o pacote de produção com respostas simuladas em PC, celular, visitante e falha de consulta. Não gravamos cartas reais nos testes.

### 15/12/2026 — integração publicada e cartas físicas

A Vercel recebeu `ee4db3a` no deploy `dpl_CoHhNeYqDWjWcfNog7RX8h5bMUhF`. Depois aplicamos `physical_cards` no Supabase e conferimos as permissões. Os dados de compra ficam restritos ao dono. A versão de 16/12 inclui essa integração.

### 15/12/2026 — separação das branches

Testadas em sequência e isoladamente sobre d1980a3, com build e Chromium usando dados simulados.

- `feat/cartas-faltantes-deck` (0d436fd) — contagem, exclusão da Pokédex e envio aos desejos.
- `feat/painel-home` (ac0c5dc) — resumo, modo, zoom, atalhos e câmera sem permissão.
- `feat/dados-carta-fisica` (d422512) — edição, valores, visitante e migração em PostgreSQL 18 local com esquema reduzido.
- `feat/filtros-galeria` (9ffc679) — combinações e limpeza em 320, 360 e 1280 px.
- `fix/links-publicos` (8b19d6e) — cópia automática e manual.

Integração local conferida contra os 48 arquivos originais. Build com aviso de tamanho, 11 testes e os cinco roteiros de navegador passaram. Nenhuma alteração na main, push, publicação ou SQL em produção.

### 15/12/2026 — links públicos

Fichários, Excesso, Pokédex, decks, desejos e perfil usam o domínio público configurável por VITE_PUBLIC_SITE_URL. Publicado diretamente na Vercel (dpl_7pdSi33APES1kKCbQMBNjr5N9qau) sobre d1980a3 com apenas a correção, sem push ou SQL. Onze testes passaram e os builds concluíram com aviso de tamanho. Chromium confirmou cópia automática e manual localmente e em produção, com nove imagens do Excesso sem login.

### 15/12/2026 — filtros das galerias

Tipos e gerações da PokéAPI adicionados ao catálogo local. Nome parcial, tipo, geração, raridade e idioma combinam com os filtros anteriores. Os critérios de carta exigem uma mesma edição e a galeria exibe a correspondente. Dez testes passaram. Build com aviso de tamanho. Chromium com dados simulados validou o build e o Vite em 320, 360 e 1280 px, incluindo paginação, limpeza, imagem da edição sem destaque e ausência de consultas ao filtrar. Sem alteração no banco ou publicação.

### 15/12/2026 — dados da carta física

Estado, empresa, nota, preço pago e data na Pokédex, nos fichários e no Excesso. Resultado por unidade com valor manual ou PKX-1. Compra privada em cards e folhas.slot_purchases, lida pelas views my_physical_cards e my_physical_pages. Build com aviso de tamanho e seis testes passaram. PostgreSQL 18 temporário com esquema reduzido confirmou permissões, isolamento e restrições. Chromium com respostas simuladas confirmou edição, selo, preço manual, mercado e acesso público, além de Home e decks. Sem SQL ou publicação em produção.

### 15/12/2026 — painel inicial

O início usa a coleção do perfil, conta fichários pessoais e decks e exibe as seis últimas cartas com data conhecida. Novas inclusões nos fichários e no Excesso guardam added_at no espaço. O menu acompanha a largura na Home e aceita escolha por mode. Build passou com aviso de tamanho. Chromium com dados simulados em 320 e 1280 px validou contagem, ordem, zoom, modos, atalhos, câmera sem permissão, coleção vazia e falha de leitura. Regressão de decks passou. Sem publicação.

### 15/12/2026 — exclusão da Pokédex nos decks

A conferência dos decks ignora a Pokédex e suas folhas extras. Perfil e sets mantêm a coleção completa. Build e três testes passaram. Chromium com dados simulados confirmou a ausência de consulta a cards, o filtro das folhas extras e o envio das faltantes em PC e celular. Sem publicação.

### 15/12/2026 — cartas faltantes do deck

O detalhe do deck compara a coleção de quem está conectado por edição TCGdex, somando idiomas e descontando cópias já usadas. O atalho envia um desejo por edição faltante e preserva entradas existentes. Três testes de lógica e build passaram, com aviso de tamanho do pacote. Chromium com respostas simuladas em 360 e 1280 px confirmou contagem, edição, leitura pública, falha de consulta, deck completo e desejos repetidos. Sem mudança no banco ou publicação.

### 15/12/2026 — produção

Após autorização, push para main e deploy direto do mesmo commit na Vercel. Consulta pública retornou 464 destaques e nenhum fichário indevido. Teste anônimo no domínio final carregou as nove imagens da primeira folha de 114 em 360 px. Filtros confirmados no pacote publicado e testados localmente com dados simulados, pois o Excesso é privado.

### 15/12/2026 — filtros do Excesso

Painel por nome, número, região, coleção e presença de carta. Build passou com aviso de tamanho. Chromium com dados simulados em 320, 360 e 1280 px confirmou paginação, filtros combinados, limpeza, edição da quantidade no espaço original e leitura pública. Sem mudanças no banco nem publicação.

### 15/12/2026 — PRE, CRI e PFL

Conferida uma cópia de cada carta adicionada (Shaymin PRE, Skuntank e Ferrothorn CRI, Toxel PFL). Mantidas as três cópias de Shaymin DLR. A próxima carta inédita precisa de uma nova folha.

### 15/12/2026 — Wishiwashi ex

Confirmada uma cópia de DLR 029/103 e o total de 215 cartas no Excesso. Manter a distinção entre versões nos próximos lotes.

### 15/12/2026 — Pokémon de DLR, parte 3

Somadas 41 cópias em 25 espaços existentes e cadastradas 11 cópias em 9 novos espaços. A releitura confirmou todas as quantidades e 103 cartas distintas. Manter a identificação por coleção e número nos próximos lotes.

### 15/12/2026 — link da Pokédex

O link consultava somente as folhas extras. A visualização agora monta as folhas numeradas em modo de leitura e mantém as extras no fim. Menu ajustado para telas estreitas. Build passou com aviso de tamanho. Chromium com respostas simuladas validou outra conta, visitante sem login, navegação, ficha privada e fichário comum. Próximo passo após autorização para integração é testar docs/sql/shared_pokedex.sql com as permissões reais antes de publicar. Nenhuma alteração no banco ou na Vercel.

### 15/12/2026 — Pokémon de DLR, parte 2

Somadas 28 cópias em 18 espaços existentes e cadastradas 39 cópias em 20 novos espaços. A releitura confirmou as 94 cartas distintas e suas quantidades. Aguardar a próxima parte.

### 15/12/2026 — Pokémon de DLR, parte 1

Adicionadas 52 cópias de 39 cartas. A releitura confirmou todas as quantidades e 74 imagens distintas em 74 espaços ocupados. Aguardar a próxima parte.

### 15/12/2026 — Pokémon de PBL

Adicionadas 25 cartas de 22 espécies. A releitura confirmou os 22 registros do lote e as quantidades. Segue pendente o teste entre sessões.

### 15/12/2026 — Excesso

Conferidas 18 cópias em 13 espaços no Supabase, incluindo uma de cada número de 094 a 097 de DLR. A próxima validação do aplicativo continua sendo o teste entre sessões.

### 14/12/2026 — atualização automática

O histórico do Claude registra que a carta de teste apareceu e sumiu sem recarregar a galeria. No Excesso, a leitura pausou com o espaço aberto e voltou ao fechar. O teste deixou uma folha vazia no Excesso. Nenhuma exclusão foi feita nesta retomada.

### 14/12/2026 — retomada no Codex

Conferidos o histórico, as rotas e o Git local. Instruções do Codex e do Claude alinhadas, guias indexados e duas deckboxes e uma imagem recuperadas de Downloads. O build de produção passou com aviso de tamanho do pacote principal (831 kB minificado). Os testes de navegador acima são da sessão anterior. Retomar pela seção “Agora”.
