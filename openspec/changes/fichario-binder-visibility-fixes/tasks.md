# Tasks

## 1. Visual de fichário

- [x] 1.1 Criar `Binder` (capa, folhas, espiral, bolso vazio) e utilitários `capa-fichario`, `folha-fichario`, `bolso-fichario`
- [x] 1.2 Pokédex PC com duas páginas por visualização e cartas ajustadas à área; Pokédex celular com uma página
- [x] 1.3 Fichários do usuário com duas folhas lado a lado no PC (uma no celular), página "sem folha" quando ímpar e "Excluir" por folha
- [x] 1.4 Mesclagem restrita a uma folha por vez

## 2. Formato fixo

- [x] 2.1 Remover a edição de colunas/linhas da tela do fichário; folhas novas usam o formato salvo
- [x] 2.2 Tela de criação com aviso de formato fixo e prévia de duas páginas em altura fixa (sem deslocar o formulário)

## 3. Visibilidade e exclusão

- [x] 3.1 `ConfirmDialog` dentro do app substituindo `window.confirm` (foco em "Cancelar" nas ações destrutivas, Esc, Tab preso)
- [x] 3.2 `useFicharioVisibility`: troca público/privado com confirmação e estado atualizado só após o banco confirmar (fichários e Pokédex)
- [x] 3.3 `deleteFichario`: apaga o fichário (folhas por cascade) e depois as imagens; botão "Excluir fichário" dentro do fichário e na lista, com checagem de erro

## 4. Banco de dados (Supabase)

- [x] 4.1 Policies de leitura para `anon`: `ficharios_select_public_anon` e `folhas_select_public_anon`
- [x] 4.2 Remover cópias duplicadas de `__pokedex_extra__` (mantida a mais antiga por usuário) e criar índice único `ficharios_one_pokedex_extra_per_user`
- [x] 4.3 Remover policies temporárias de `placeholder-cards`; revogar `TRUNCATE` e escrita de `anon` em `ficharios`/`folhas`

## 5. Correções de busca

- [x] 5.1 `getOrCreatePokedexExtra`: usar a cópia mais antiga e compartilhar a chamada em andamento
- [x] 5.2 Filtro de fichários internos com `LIKE '\_\_%'` na lista "Meus Fichários" e na aba Explorar

## 6. Falhas silenciosas (revisão do agente silent-failure-hunter)

- [x] 6.0.1 `AuthContext`: falha ao carregar o perfil não trava mais o app (loading sempre termina)
- [x] 6.0.2 Fichário: salvar/limpar/mesclar espaço, renomear, adicionar e excluir folha conferem o banco, revertem e avisam; erro de rede não vira "não encontrado"
- [x] 6.0.3 Espaço: imagem removida só sai do Storage ao salvar; upload com `?v=` contra cache
- [x] 6.0.4 Cartas: salvar mantém o formulário aberto com o erro; destaque nunca fica vazio; excluir com confirmação dentro do app, apagando a linha antes da imagem
- [x] 6.0.5 Pokédex: folhas extras revertem em falha; migração antiga só apaga a cópia local se gravou
- [x] 6.0.6 Perfil: nome e foto só mostram "salvo" quando o banco confirma
- [x] 6.0.7 Lista e Explorar: erro de consulta aparece; busca escapa `%`/`_`; resposta antiga não sobrescreve a nova

## 7. Verificação

- [x] 7.1 Build de produção sem erros
- [x] 7.2 Visual de fichário conferido no navegador (claro e escuro)
- [x] 7.3 Fichário público aberto sem login em modo somente leitura; privados não retornados
- [x] 7.4 Tela de criação: posições do formulário iguais de 1×1 a 10×20
- [x] 7.5 Banco: uma Pokédex por conta, policies temporárias removidas e `TRUNCATE` revogado
- [x] 7.6 Logado: trocar a Pokédex para pública, recarregar e confirmar que permanece pública
- [x] 7.7 Teste completo logado (2026-12-09): criar, folhas, mesclar, busca TCGdex (FR → "Outro"), remover imagem e cancelar, público/privado com visitante sem login, cartas (destaque e exclusão), excluir folha e fichário

## 8. Bugs encontrados no teste logado

- [x] 8.1 Fichário privado abria como "não encontrado" pelo link ou ao recarregar: carregamento agora espera o login ser recuperado
- [x] 8.2 Resultados da busca TCGdex no espaço do fichário ficavam com 2 px de altura (itens encolhiam na lista com altura máxima)
- [x] 8.3 Sem a primeira medição da área, as cartas iam ao tamanho máximo e o fichário era cortado à esquerda: mede ao montar e usa `justify-center-safe`
