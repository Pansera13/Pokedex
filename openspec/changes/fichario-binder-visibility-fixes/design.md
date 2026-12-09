# Design

## Visual de fichário
`Binder` desenha capa, páginas e espiral; as telas só passam o conteúdo de cada página. O tamanho das cartas é calculado a partir da área disponível (altura e largura) para as duas páginas caberem sem rolagem, com teto no tamanho real da carta (63 × 88 mm). Espaços vazios aparecem como bolsos vazios.

## Formato fixo e prévia
A edição de colunas/linhas saiu da tela do fichário; `makeSlots(cols, rows)` usa o formato salvo. Na criação, a prévia tem altura fixa e calcula o tamanho das casas com unidades de container (`cqw`/`cqh`), sem JavaScript, para não empurrar o formulário.

## Confirmações
`window.confirm` foi trocado por `ConfirmDialog` (foco inicial em "Cancelar" nas ações destrutivas, Esc, Tab preso no modal, botão desativado enquanto salva). A troca de visibilidade fica em `useFicharioVisibility` e só atualiza a tela depois que o banco devolve o novo valor.

## Exclusão
`deleteFichario` apaga primeiro o fichário (folhas saem por `ON DELETE CASCADE`) e só então remove as imagens do Storage; falha no Storage deixa arquivo órfão, mas não desfaz a exclusão.

## Pokédex única
`maybeSingle()` falhava com 2+ cópias e o código criava outra. Agora `getOrCreatePokedexExtra` pega a mais antiga, compartilha a chamada em andamento (StrictMode) e, se o insert colidir, busca de novo. No banco, índice único parcial `(user_id) where name = '__pokedex_extra__'`.

## Filtro de internos
`LIKE '__%'` trata `_` como coringa e escondia todo nome com 2+ letras. O padrão passou a `'\_\_%'`.

## Leitura pública
Policies `SELECT` para `anon`: `ficharios` com `is_public` e `folhas` cujo fichário é público. Escrita continua só para o dono autenticado.
