# Tasks

## 1. Infraestrutura Supabase

- [x] 1.1 Criar projeto no Supabase e anotar `SUPABASE_URL` e `SUPABASE_ANON_KEY`; verificar acesso ao dashboard
- [x] 1.2 Executar migration SQL para criar a tabela `cards` com o índice único de carta destaque; verificar que a tabela aparece no schema do Supabase
- [x] 1.3 Criar bucket `card-images` no Supabase Storage com política pública de leitura; verificar que um upload de teste retorna URL acessível publicamente

## 2. Scaffolding do projeto

- [x] 2.1 Criar projeto React + Vite (`npm create vite@latest`) e instalar dependências: `tailwindcss`, `react-router-dom`, `@supabase/supabase-js`; verificar que `npm run dev` inicia sem erros
- [x] 2.2 Configurar Tailwind CSS (`tailwind.config.js` + `index.css`); verificar que uma classe utilitária como `text-red-500` é aplicada corretamente
- [x] 2.3 Criar arquivo `.env` com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`; criar `src/lib/supabase.js` que exporta o client; verificar que o client inicializa sem erros no console

## 3. Imagens placeholder do PDF

- [x] 3.1 Criar script Python `scripts/extract-placeholders.py` que usa `pymupdf` (fitz) para: renderizar cada página do PDF em alta resolução, dividir a imagem da página em grade 3×3 (9 cartas por página, da esquerda para direita e de cima para baixo), e salvar cada recorte como `{pokemon_id}.png` (1 a 1025) na pasta `scripts/placeholders/`; verificar que a pasta contém exatamente 1025 arquivos após a execução
- [x] 3.2 Inspecionar visualmente ao menos 10 imagens extraídas (início, meio e fim da sequência) para confirmar que o recorte está correto e cada imagem corresponde ao Pokemon esperado; ajustar coordenadas de corte se necessário
- [x] 3.3 Criar bucket `placeholder-cards` no Supabase Storage com política pública de leitura
- [x] 3.4 Criar script `scripts/upload-placeholders.js` que faz upload de todas as imagens extraídas para o bucket `placeholder-cards` com o nome `{pokemon_id}.png`; verificar que os uploads concluem sem erro e as URLs são acessíveis publicamente
- [x] 3.5 Verificar ao menos 5 URLs de placeholder no navegador (início, meio e fim da Pokédex) para confirmar que as imagens corretas estão vinculadas ao número do Pokemon correto

## 4. Dados estáticos dos Pokemon

- [x] 4.1 Criar script `scripts/fetch-pokemon.js` que consome a PokéAPI (`/api/v2/pokemon?limit=1025`) e gera `src/data/pokemon.json` com campos `id`, `name` e `region`; verificar que o JSON contém exatamente 1025 entradas
- [x] 4.2 Executar o script e commitar `src/data/pokemon.json`; verificar os primeiros e últimos registros (Bulbasaur #1, Pecharunt #1025) e a cobertura de todas as regiões

## 5. Galeria de Pokemon

- [x] 5.1 Criar componente `PokemonGrid` que carrega `pokemon.json` e renderiza um card por Pokemon com nome e número da Pokédex; verificar que 1025 cards são renderizados na tela
- [x] 5.2 Exibir a imagem placeholder do bucket `placeholder-cards` para cada Pokemon sem carta registrada, e a imagem da carta destaque (bucket `card-images`) para os que têm; verificar que Pokemon sem carta mostram o placeholder correto
- [x] 5.3 Buscar cartas registradas do Supabase na inicialização e sobrepor com `image_url` da carta destaque quando disponível; verificar que um Pokemon com carta cadastrada exibe a imagem da carta
- [x] 5.4 Adicionar indicador visual (ex: badge) nos cards de Pokemon que possuem carta registrada; verificar que o indicador aparece apenas nos Pokemon com registro
- [x] 5.5 Configurar React Router com rota `/` para a galeria e rota `/pokemon/:id` para detalhes; verificar navegação entre as rotas

## 6. Filtros da galeria

- [x] 6.1 Criar componente `FilterPanel` com controles: intervalo de número da Pokédex, região (dropdown com todas as regiões), coleção (dropdown das coleções registradas), status (todos / com carta / sem carta); verificar que o painel renderiza sem erros
- [x] 6.2 Implementar lógica de filtragem reativa: ao alterar qualquer filtro, a grade exibe apenas os Pokemon que satisfazem todos os critérios simultaneamente; verificar que combinações de filtros produzem subconjuntos corretos
- [x] 6.3 Persistir estado dos filtros nos search params da URL (ex: `?region=kanto&status=registered`); verificar que os filtros são restaurados ao acessar a URL diretamente ou pressionar back
- [x] 6.4 Implementar botão "Limpar filtros" que remove todos os parâmetros da URL e restaura a exibição completa dos 1025 Pokemon; verificar comportamento

## 7. Tela de detalhes / registro de carta

- [x] 7.1 Criar rota `/pokemon/:id` que exibe o nome, número e placeholder do Pokemon; adicionar botão "Voltar" que retorna à galeria preservando filtros e posição de rolagem; verificar navegação back
- [x] 7.2 Criar componente `CardList` que busca todas as cartas do Pokemon no Supabase e as exibe em lista com campos: imagem, coleção, idioma, raridade, notas e indicador de destaque; verificar que cartas existentes são listadas corretamente
- [x] 7.3 Criar componente `CardForm` com campos: upload de imagem, coleção (texto livre), idioma (select: Japonês / PT-BR / Coreano / Inglês / Outros), raridade (select: Comum / Incomum / Rara / Rara Holo / Ultra Rara / Rara Secreta), notas (textarea); verificar que todos os campos são exibidos e interativos
- [x] 7.4 Implementar upload de imagem para o bucket `card-images` no Supabase Storage; verificar que a URL pública da imagem é retornada e exibida no preview após o upload
- [x] 7.5 Implementar `INSERT` de nova carta na tabela `cards`; a primeira carta registrada para um Pokemon deve ter `is_featured = true` automaticamente; verificar que o registro aparece no Supabase após salvar
- [x] 7.6 Implementar botão "Adicionar carta" na tela de detalhes de Pokemon que já tem cartas; verificar que é possível registrar uma segunda carta para o mesmo Pokemon sem erro
- [x] 7.7 Implementar botão "Definir como destaque" em cada carta da lista; ao clicar, atualiza `is_featured = true` na carta selecionada e `is_featured = false` em todas as outras do mesmo Pokemon; verificar que a galeria passa a exibir a nova carta destaque
- [x] 7.8 Implementar edição de carta existente (UPDATE no Supabase), incluindo substituição de imagem no Storage; verificar que alterações são persistidas e refletidas na galeria
- [x] 7.9 Implementar exclusão de carta com confirmação; se a carta excluída era destaque e ainda existem outras, promover automaticamente a mais recente como destaque; verificar comportamento

## 8. Integração e polish

- [x] 8.1 Testar fluxo completo: galeria com placeholders → registrar carta → verificar troca de placeholder por carta → filtrar → editar → trocar destaque → excluir; verificar consistência de estados
- [x] 8.2 Garantir que a posição de scroll da galeria é restaurada ao voltar da tela de detalhes; verificar com rolagem para o meio da lista antes de navegar

## Workflow follow-up

- Arquivar a change após conclusão da implementação e validação.
