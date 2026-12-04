# Design

## Context

Projeto greenfield — sem código existente. Ver `proposal.md` para motivação. A aplicação é de uso pessoal/single-user: não há requisito de autenticação multi-usuário na fase inicial.

## Goals / Non-Goals

**Goals:**
- SPA leve e funcional para gerenciar coleção TCG pessoal
- Dados e imagens persistidos no Supabase
- Filtros reativos sem reload de página
- Estado de filtros preservado na URL para navegação back/forward

**Non-Goals:**
- Autenticação de múltiplos usuários
- Sincronização em tempo real entre dispositivos
- Integração com preços ou marketplace TCG
- Importação/exportação de dados em lote
- Mobile app nativo

## Decisions

### 1. Framework: React + Vite
React com Vite (sem SSR). Razão: aplicação pessoal sem requisito de SEO; Vite oferece dev experience mais simples que Next.js para este caso. Alternativa descartada: Next.js — complexidade desnecessária para ferramenta pessoal sem SSR.

### 2. Dados dos Pokemon: JSON estático gerado a partir da PokéAPI
Um arquivo `src/data/pokemon.json` com os 1025 Pokemon (id, nome, região) gerado uma única vez via PokéAPI e commitado no repositório. Razão: evita chamadas à API externa a cada carregamento, sem custo de manutenção — os dados de Pokemon são estáticos. Alternativa descartada: buscar da PokéAPI em runtime — acrescenta latência e dependência de disponibilidade externa.

### 3. Supabase: banco + storage
- **Tabela `cards`**: armazena os detalhes de cada carta registrada (pokemon_id, collection, language, image_url, notes).
- **Bucket `card-images`**: imagens das cartas com acesso público de leitura.
- Razão: o usuário já especificou Supabase; unifica banco e storage em um único serviço sem back-end dedicado.

### 4. Roteamento: React Router v6
Duas rotas: `/` (galeria) e `/pokemon/:id` (detalhes). Estado de filtros mantido como search params na URL (`?region=kanto&status=registered`). Razão: o estado na URL preserva filtros ao pressionar back e permite bookmarking.

### 5. Estilização: Tailwind CSS
Utilitário; bom para grids responsivos sem CSS boilerplate. Alternativa descartada: CSS Modules — mais verboso para ajustes finos de grid.

## Schema Supabase

```sql
create table cards (
  id           uuid primary key default gen_random_uuid(),
  pokemon_id   integer not null,         -- 1–1025; múltiplas cartas por Pokemon permitidas
  collection   text,
  language     text,                     -- 'JA' | 'PT_BR' | 'KO' | 'EN' | 'OTHER'
  rarity       text,                     -- 'COMMON' | 'UNCOMMON' | 'RARE' | 'HOLO_RARE' | 'ULTRA_RARE' | 'SECRET_RARE'
  image_url    text,
  notes        text,
  is_featured  boolean not null default false,  -- carta exibida na galeria principal
  created_at   timestamptz default now(),
  updated_at   timestamptz default now()
);

-- Garante apenas uma carta destaque por Pokemon
create unique index cards_featured_pokemon_idx
  on cards (pokemon_id)
  where is_featured = true;
```

Bucket `card-images` com política pública de leitura; uploads autenticados via service role key no cliente (single-user).

## Risks / Trade-offs

- **Service role key exposta no cliente**: risco aceitável para ferramenta pessoal offline/localhost; mitigação → usar Row Level Security com anon key se a app for hospedada publicamente no futuro.
- **JSON de 1025 Pokemon embutido**: ~50–80 KB adicional no bundle; negociável para ferramenta pessoal.
- **Sem paginação server-side**: com 1025 itens e grade DOM simples, renderização pode ser lenta em dispositivos baixo desempenho → mitigação: virtual scroll se necessário (a implementar se houver queixa de performance).

## Migration Plan

1. Criar projeto Supabase e configurar bucket `card-images`
2. Executar migration SQL para criar tabela `cards`
3. Gerar `pokemon.json` via script que consome a PokéAPI
4. Scaffoldar projeto React + Vite com Tailwind e React Router
5. Implementar galeria, detalhes e filtros
6. Deploy opcional (Vercel/Netlify) se desejar acesso remoto

## Open Questions

Nenhuma questão em aberto.
