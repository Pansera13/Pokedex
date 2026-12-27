# Retomada da Pokédex TCG pelo Claude

Em 16/12/2026, [produção](https://pokedex20-two.vercel.app/) recebeu `fb55c87` de `feat/origens-cartas-deck` na Vercel (`dpl_DbnBgdeQBZaLCtnUGTxKBnEcZEkH`). As migrações `physical_cards.sql` e `deck_card_sources.sql` já foram aplicadas no Supabase. Não reaplique esses scripts.

## Como continuar

Leia [CLAUDE.md](CLAUDE.md), [task.md](task.md) e o [guia de validação](docs/README.md#validacao). No repositório local, parta de `docs/continuidade-claude`, que contém o mesmo código publicado, com documentação atualizada. A referência local de `origin/main` estava em `d1980a3`. Não houve push nem merge na main. Verifique a base antes de qualquer publicação. Crie uma branch por mudança e termine os testes antes de iniciar outra.

O ZIP é uma cópia sem histórico Git, credenciais, modelos 3D ou dependências instaladas. Para executar localmente, configure um ambiente de teste conforme o guia. O TXT reúne os documentos de continuidade.

## O que mudou

| Área | Comportamento | Referência Git |
| --- | --- | --- |
| Decks | Mostra tenho, falta, total e atalho para desejos. | `feat/cartas-faltantes-deck` · `0d436fd` |
| Home | Total de cópias, progresso por espécie, fichários, decks, seis adições recentes e atalhos para fichários, decks, Excesso e câmera. Celular até 767 px. Aceita `?mode=pc` e `?mode=mobile`. | `feat/painel-home` · `ac0c5dc` |
| Carta física | Estado NM, LP, MP, HP ou DMG, empresa PSA, CGC ou BGS, nota de 1 a 10 em meios pontos, selo, preço unitário e data. Resultado por cópia = valor atual manual ou de mercado menos o preço pago. | `feat/dados-carta-fisica` · `d422512` |
| Galerias | Nome, tipo inclusive secundário, geração, raridade e idioma em PC e celular. Os 1.025 Pokémon têm dados locais de tipo e geração. | `feat/filtros-galeria` · `9ffc679` |
| Compartilhamento | Links públicos usam `VITE_PUBLIC_SITE_URL` quando configurada. | `fix/links-publicos` · `8b19d6e` |
| Origens | Ajustes por usuário, deck e edição, sobre a integração `ee4db3a`. | `feat/origens-cartas-deck` · `fb55c87` |

## Regra dos decks

Em `DeckDetailPage.tsx`, “Ajustar cópias” abre `DeckSourcesDialog.tsx`. Só o Excesso começa marcado. A pessoa pode somar cópias soltas sem cadastrá-las, conferir fichário, folha e espaço e marcar ou desmarcar cada origem. Pokédex e folhas extras ficam fora. As escolhas não alteram o estoque nem a quantidade pedida na receita.

`src/lib/deckCollection.ts` distribui o saldo da edição entre linhas de idiomas diferentes sem duplicar cópias. O atalho inclui IDs distintos que faltam e preserva desejos existentes. Visitantes sem sessão não veem ajustes pessoais. A Home e o perfil continuam usando a coleção completa.

O [mapa dos dados](docs/CODEMAPS/data.md) descreve a tabela privada e as views `my_physical_cards` e `my_physical_pages`. Evite `SELECT *` nas tabelas compartilhadas. Preço pago e data são privados.

## Evidências e limites

- Passaram 15 testes Node e o build do Vite com `--configLoader runner`. O pacote principal minificado ficou em cerca de 894 kB, acima do aviso de 500 kB.
- Cinco cenários locais no Chromium cobriram decks, Home, galerias, dados físicos e links com dados simulados. O SQL foi exercitado em PostgreSQL local com usuários fictícios.
- Em produção, foram conferidos o domínio, a tela de login, a política da tabela e o bloqueio de leitura anônima. O cliente publicado foi testado em PC, celular, modo visitante e erro de gravação com o Supabase simulado.
- Ainda falta conferir persistência entre dispositivos e privacidade com duas contas reais de teste. Não houve gravação autenticada de cartas em produção nesta verificação nem teste com câmera física.
