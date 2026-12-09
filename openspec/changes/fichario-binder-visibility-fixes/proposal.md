# Proposal

> Registro feito após a implementação (2026-12-09), para manter as specs fiéis ao sistema.

## Why

Os fichários pareciam uma grade solta, sem cara de fichário. O formato colunas × linhas podia ser trocado depois de criado, apagando as folhas. Além disso, vários defeitos deixavam o uso confuso:

- Trocar público/privado não fazia nada: a confirmação usava a janela nativa do navegador, que pode ser bloqueada, e a ação saía sem aviso.
- Fichário público não abria pelo link para quem não estava logado.
- A Pokédex criava uma cópia nova e privada a cada visita, então a troca para público "voltava" ao recarregar.
- A lista "Meus Fichários" escondia todos os fichários (filtro `LIKE '__%'` sem escape).
- Na criação, mudar colunas/linhas fazia o formulário inteiro pular.

## What Changes

- **Visual de fichário real**: capa, duas páginas lado a lado (esquerda e direita) com espiral no meio e bolsos atrás das cartas. No PC aparecem 2 páginas; no celular, 1.
- **Pokédex**: muda só o fundo das páginas; colunas × linhas continuam livres e valem por página, com 2 páginas por visualização no PC.
- **Formato fixo**: colunas × linhas são escolhidas na criação e não mudam; toda folha nova segue esse formato. Prévia com altura fixa na criação.
- **Confirmações dentro do app** para trocar visibilidade e excluir, com mensagem de erro real quando o banco recusa.
- **Excluir fichário** pela lista e por dentro do fichário, apagando folhas e imagens enviadas.
- **Leitura pública sem login** de fichários públicos e suas folhas.
- **Uma Pokédex por conta**: a busca usa a cópia mais antiga e o banco impede duplicatas.
- **Filtro de fichários internos** corrigido na lista e aplicado também na aba Explorar.

## Capabilities

### New Capabilities

*(nenhuma)*

### Modified Capabilities

- `collections/collection-manager`: visual de fichário, formato fixo, confirmações, exclusão, leitura sem login, Pokédex única e lista completa
- `collections/public-discovery`: Explorar não mostra fichários internos
- `pokemon-gallery`: Pokédex exibida como fichário de duas páginas

## Impact

- **Frontend**: novo `Binder.jsx`, `ConfirmDialog.jsx`, `useFicharioVisibility.js`, `lib/ficharios.js`; alterações em `FicharioDetailPage`, `FichariosPage`, `NewFicharioPage`, `GalleryPage`, `MobileGalleryPage` e `index.css`
- **Supabase**: policies `ficharios_select_public_anon` e `folhas_select_public_anon` (leitura para `anon`); índice único `ficharios_one_pokedex_extra_per_user`; remoção das cópias duplicadas de `__pokedex_extra__`; remoção das policies temporárias de `placeholder-cards`; `TRUNCATE` revogado
- **Quebra**: links antigos para cópias duplicadas da Pokédex deixam de funcionar
