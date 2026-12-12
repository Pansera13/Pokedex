# Plan: Curtidas, comentários e feed (PKX-8)

**Origem**: pedido direto do usuário em 2026-12-11 ("FAZ UMA BRANCH E FAZ A SEGUINTE ATUALIZACAO")
**Branch**: social (criada da main ea3b772)

## Para retomar
Veja a primeira caixa `[ ]` em "Progresso". Supabase project_id `aymueopgbwossrtgizxc`.

## Decisões
- `likes` e `comments` genéricas: `target_type` ('fichario' | 'deck') + `target_id`. Sem FK polimórfica: um trigger
  apaga curtidas/comentários quando o fichário ou deck é excluído.
- Só dá para curtir/comentar fichário ou deck **público**. Qualquer um (inclusive sem login) vê contagem e comentários
  de públicos; o dono continua vendo os comentários se tornar privado.
- Comentário: 1–500 caracteres; apaga quem escreveu **ou o dono** do fichário/deck. Sem edição.
- Feed "Adicionadas recentemente": cartas da Pokédex (`cards.created_at`) de **outros** usuários com perfil público
  (a RLS de `cards` já só libera esses). Nome do dono via `profiles`.
- Explorar (FichariosPage): contador de curtidas nos fichários, seção de decks públicos e o feed.

## Progresso
- [x] S1 (SQL rodado pelo usuário em 2026-12-12; testado: curtir, comentar, apagar, contador no Explorar) Migração `add_social` (tabelas, índices, RLS, funções, trigger de limpeza)
- [x] S2 `src/lib/social.js`
- [x] S3 `LikeButton.jsx`, `Comments.jsx`, `RecentFeed.jsx`
- [x] S4 Integrar: FicharioDetailPage, DeckDetailPage, Explorar
- [x] S5 Build, navegador, `ecc:react-reviewer` + `ecc:database-reviewer`; corrigir
  - FEITO: SQL reescrito com as correções do database-reviewer (idempotente, limite 500 com espaços, autor vê o próprio
    comentário, limite de 5 comentários/min, execute fechado). Build ok antes das correções de React.
  - FEITO em 2026-12-12 (correções do react-reviewer, build ok; teste visual pendente: navegador deslogado):
    1. `CommentsButton` em Comments.jsx (botão "💬 N" + gaveta com Esc, foco inicial/armadilha/retorno, h-dvh) e usar no
       FicharioDetailPage no lugar do botão + gaveta atuais (remover estado commentsOpen); botão some se tabela não existe
    2. `likeCounts` contando no banco por item (head count) em vez de baixar linhas (limite de 1000)
    3. `key={...id}` em LikeButton/Comments; `.catch` no carregamento de decks públicos (FichariosPage)
    4. LikeButton: sem login mostra "Entre na sua conta para curtir"; `shrink-0`
    5. Comments: esconder formulário quando a lista deu erro; RecentFeed: Math.floor no timeAgo
  - TESTADO em 2026-12-12 com conta de teste (id 11111111-2222-4333-8444-555555555555, "Conta Teste", sem senha): feed, gaveta (foco, Esc, retorno do foco), comentar, dono x visitante, RLS barra apagar comentário alheio. Commit só se o usuário pedir
- [x] S6 Docs (CLAUDE.md, CODEMAPS); avisar o usuário (não commitar sem pedido)
