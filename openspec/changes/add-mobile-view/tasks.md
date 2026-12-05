# Tasks

## 1. Roteamento

- [x] 1.1 Em `src/App.jsx`, adicionar rota `/` → `HomePage`, mover GalleryPage para `/pc`, adicionar rota `/mobile` → `MobileGalleryPage`; verificar que `/login` e `/register` continuam acessíveis sem autenticação
- [x] 1.2 Verificar que `/pc` carrega a galeria existente e `/pokemon/:id` continua funcionando normalmente (botão Voltar retorna para a rota de origem)

## 2. Tela Inicial (HomePage)

- [x] 2.1 Criar `src/pages/HomePage.jsx` com dois botões: "Pokédex PC" (navega para `/pc`) e "Pokédex Mobile" (navega para `/mobile`); exibir o nome do usuário e o botão Sair no topo; verificar que a página renderiza em `/` após login
- [x] 2.2 Verificar que clicar em cada botão navega para a rota correta

## 3. Galeria Mobile (MobileGalleryPage)

- [x] 3.1 Criar `src/pages/MobileGalleryPage.jsx` que carrega dados do Supabase (igual à GalleryPage) e renderiza os Pokémon filtrados num grid de 2 colunas com scroll vertical contínuo usando `PokemonCard`; verificar que todos os 1025 cards aparecem
- [x] 3.2 Implementar filtros colapsáveis: botão no header que alterna `showFilters`; quando aberto renderiza o `FilterPanel` existente; verificar que os filtros funcionam e recolhem corretamente
- [x] 3.3 Persistir estado dos filtros nos search params da URL (igual à GalleryPage); verificar que ao voltar da tela de detalhes os filtros são restaurados
- [x] 3.4 Adicionar botão "← Início" no header da galeria mobile que navega para `/`; verificar navegação

## 4. Verificação de Integração

- [x] 4.1 Fluxo completo mobile: login → tela inicial → botão Mobile → galeria → aplicar filtro → tocar num card → tela de detalhes → voltar → confirmar que filtros estão preservados
- [x] 4.2 Fluxo completo PC: login → tela inicial → botão PC → galeria fichário → registrar carta → verificar badge verde na galeria

## Workflow follow-up

- Arquivar a change após os testes de integração passarem.
