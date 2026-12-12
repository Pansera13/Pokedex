# Plan: Trocas entre usuários (PKX-3)

**Origem**: /ecc:plan em 2026-12-12 — APROVADO ("sim") com 2 mudanças do usuário (abaixo)
**Branch**: trocas (criada de social d6fc439)
**Complexidade**: Grande

## Resumo
O app cruza o Excesso público de cada usuário com as listas de desejos públicas e sugere trocas
("Conta Teste tem 3× Pikachu no Excesso, e Pikachu está na sua lista"). Dá para propor uma troca
(cartas dele que você quer × cartas suas que ele quer), aceitar, recusar ou cancelar. Um contador
no menu avisa quando chega proposta nova.

## Decisões
- **Leitura já liberada**: Excesso público (`ficharios.__excesso__` + `folhas`) e listas de desejos públicas
  (`wishlist` + `wishlist_settings`). Nenhuma policy nova de leitura nos dados de coleção.
- **Cruzamento no navegador** (`lib/trades.js`): meus desejos × Excesso público dos outros, e Excesso meu × desejos
  públicos dos outros. Casa pela **carta exata** (tcgdex_id, ou id lido da imagem com `tcgdexRefOf`); casar só pelo
  **mesmo Pokémon** aparece como "parecida" (mais fraco). Ordena quem tem mais cartas em comum nos dois sentidos.
- **Requisitos para aparecer**: para sugerir, o outro precisa de Excesso público e/ou lista de desejos pública;
  a tela explica isso quando não há sugestões.
- **Tabela `trades`**: `proposer_id`, `receiver_id`, `offer` (jsonb: cartas que eu dou), `request` (jsonb: cartas
  que eu peço), `message` (≤ 300), `status` ('pending' | 'accepted' | 'declined' | 'cancelled'), `created_at`,
  `updated_at`, `seen_by_receiver` (para a notificação). Cartas guardadas como "foto" (tcgdex_id, nome, imagem,
  quantidade) — não mexem no Excesso de ninguém.
- **Aceitar não move cartas** (troca física). MUDANÇA DO USUÁRIO: depois de aceita, cada lado tem o botão
  "Confirmar troca realizada"; quando OS DOIS confirmam, o banco (função `confirm_trade`, security definer) diminui no
  Excesso de cada um as cartas que ele deu (quantidade − 1… ou esvazia o espaço) e marca como "conseguida" na lista de
  desejos de quem recebeu. Status vira 'completed'. Cada carta da proposta guarda folha_id + posição + imagem para achar o espaço.
- **Busca por nome** (MUDANÇA DO USUÁRIO): campo "Pesquisar Pokémon" que mostra todas as cartas desse Pokémon no Excesso
  público dos outros, em qualquer idioma (casa por `pokemon_id` do espaço / nome na observação). Só Excesso público.
- **RLS**: só proponente e destinatário veem a troca. Inserir: `proposer_id = auth.uid()`, destinatário ≠ eu,
  status 'pending'. Sem UPDATE/DELETE direto: mudanças só por funções (respond_trade, cancel_trade, confirm_trade,
  mark_trades_seen) que conferem quem chama e o status atual. Cartas/mensagem não mudam depois de criada.
  Limite contra spam (ex.: 10 propostas pendentes por pessoa).
- **Notificação**: contador no menu (item "🔄 Trocas" com bolinha) = propostas recebidas pendentes não vistas;
  atualiza ao trocar de página e a cada 60 s (sem Realtime para manter simples).

## Arquivos
| Arquivo | Ação |
|---|---|
| migração `add_trades` (ou docs/sql/add_trades.sql se recusada) | tabela, índices, RLS, trigger de transição e limite |
| `src/lib/trades.js` | cruzamento (sugestões) + listar/propor/aceitar/recusar/cancelar + contador |
| `src/pages/TradesPage.jsx` | /trocas com abas Sugestões · Recebidas · Enviadas |
| `src/components/TradeDialog.jsx` | montar a proposta (escolher cartas dos dois lados + mensagem) |
| `src/components/TopNav.jsx` | item "🔄 Trocas" com contador |
| `src/App.jsx` | rota /trocas (com login) |
| `CLAUDE.md`, `docs/CODEMAPS/*` | documentar |

## Progresso
- [x] T1 (SQL rodado pelo usuário em 2026-12-12; o arquivo tinha sido corrompido e foi reescrito) Banco (`trades` + RLS + trigger de transição + limite)
- [x] T2 `lib/trades.js` (cruzamento e ações)
- [x] T3 TradesPage (3 abas) + TradeDialog
- [x] T4 TopNav (contador) + rota
- [ ] T5 (TESTADO 2026-12-12: busca, propor, segurança, aceitar, confirmar dos dois lados → Pikachu 3→2, contador; achados dos revisores corrigidos no código e em add_trades.sql; FALTA rodar o SQL novo no Supabase e retestar) Build, teste com a Conta Teste (Excesso e lista públicos), `ecc:react-reviewer` + `ecc:database-reviewer` + `ecc:security-reviewer`
- [x] T6 Docs; avisar o usuário (não commitar sem pedido)

## Riscos
| Risco | Probabilidade | Mitigação |
|---|---|---|
| Migração recusada | Média | SQL salvo em docs/sql para o usuário rodar |
| Muitos usuários públicos deixam o cruzamento lento | Baixa agora | limite de usuários/linhas lidos; depois mover para RPC no banco |
| Status alterado por quem não pode | Média | trigger valida quem muda e para qual status |
| Spam de propostas | Baixa | limite de pendentes por pessoa |
| Carta da proposta saiu do Excesso | Média | proposta guarda "foto" das cartas; tela avisa se não está mais no Excesso |
