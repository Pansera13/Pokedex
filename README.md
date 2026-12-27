<a href="https://pokedex20-two.vercel.app">
  <img src="docs/banner.png" width="100%" alt="Pokédex TCG: sua coleção de cartas Pokémon, organizada como num fichário de verdade">
</a>

<p align="center">
  <a href="https://pokedex20-two.vercel.app"><b>Abrir o site</b></a> ·
  <a href="#início-rápido"><b>Início rápido</b></a> ·
  <a href="#recursos"><b>Recursos</b></a> ·
  <a href="#arquitetura"><b>Arquitetura</b></a> ·
  <a href="#documentação"><b>Documentação</b></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white" alt="Vite 6">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/Supabase-Postgres_%C2%B7_Auth_%C2%B7_Storage-3ecf8e?logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/Vercel-deploy-000000?logo=vercel&logoColor=white" alt="Vercel">
  <a href="https://github.com/Pansera13/Pokedex/commits/main"><img src="https://img.shields.io/github/last-commit/Pansera13/Pokedex" alt="Último commit"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-blue" alt="Licença MIT"></a>
</p>

**Pokédex TCG** é um gerenciador de coleção de cartas Pokémon TCG para o navegador, no PC e no celular. Ele reúne
o que o colecionador costuma controlar em planilhas: a Pokédex dos 1025 Pokémon, fichários no formato que você
escolher, decks, lista de desejos, trocas e o valor da coleção em reais. A câmera reconhece a carta pela foto e
preenche os dados.

<p align="center">
  <img src="docs/gifs/tour.gif" width="760" alt="Tour pelas telas: início, Pokédex, fichários, decks, sets e valor da coleção">
</p>

## Sumário

- [Recursos](#recursos)
- [Telas](#telas)
- [Início rápido](#início-rápido)
- [Guia rápido](#guia-rápido)
- [Arquitetura](#arquitetura)
- [Privacidade e segurança](#privacidade-e-segurança)
- [Documentação](#documentação)
- [Desenvolvimento](#desenvolvimento)
- [Contribuindo](#contribuindo)
- [Licença](#licença)

## Recursos

| Área | O que oferece |
|---|---|
| **Pokédex** | Os 1025 Pokémon em folhas de fichário, com a carta destaque de cada um. Filtros por região, geração, tipo, raridade, idioma e coleção, e progresso por região |
| **Fichários** | Formato colunas × linhas definido na criação, espaços mesclados, modelos prontos (Pokédex por região ou set completo), duplicação em outro formato e movimentação de cartas, inclusive arrastando no PC |
| **Excesso** | Área própria para as cópias repetidas, com quantidade por carta e idioma |
| **Cadastro por câmera** | OCR no navegador lê nome e número da carta e busca na TCGdex. O modo lote salva várias cartas de uma vez |
| **Decks** | Legalidade em Standard e Expanded, importação e exportação da lista do Pokémon TCG Live, simulação de mão inicial e comparação com a coleção |
| **Valor** | Preço de mercado convertido para reais com câmbio diário, preço manual por cópia, top 10 da coleção, compra, gradeação e referência PSA 10 |
| **Sets** | Progresso de cada coleção, com contagem separada das cartas secretas |
| **Social e trocas** | Perfil, fichários, decks e lista de desejos públicos, curtidas, comentários e sugestões de troca entre colecionadores |
| **Exportação** | CSV, PDF para impressão e lista do PTCGL |

As telas se atualizam sozinhas: uma mudança feita no celular aparece no PC em poucos segundos.

<p align="center">
  <img src="docs/gifs/arte-expandida.gif" width="400" alt="Fichário 3×3 sendo preenchido com os pedaços de uma arte expandida, com o espaço central reservado para a carta">
</p>

## Telas

| Pokédex | Fichário |
|:---:|:---:|
| <img src="docs/screenshots/pokedex.png" alt="Pokédex no PC, com duas folhas 4×3 e filtros"> | <img src="docs/screenshots/fichario.png" alt="Fichário com duas artes expandidas em 3×3"> |
| **Deck** | **Valor da coleção** |
| <img src="docs/screenshots/deck.png" alt="Deck com 60 cartas, selos Standard e Expanded e cópias que faltam"> | <img src="docs/screenshots/perfil.png" alt="Valor da coleção em reais e cartas mais valiosas"> |

## Início rápido

### Usar o site

1. Acesse **[pokedex20-two.vercel.app](https://pokedex20-two.vercel.app)** e crie uma conta.
2. Na **Pokédex**, abra um Pokémon e adicione a carta, ou use a **câmera** para preencher pela foto.
3. Em **Fichários → Novo fichário**, defina nome, formato e visibilidade.
4. Para compartilhar, marque o perfil ou o fichário como **público** e envie o link. Quem abrir não precisa de conta.

### Rodar localmente

**Requisitos:** Node 24 e um projeto no Supabase.

```bash
git clone https://github.com/Pansera13/Pokedex.git
cd Pokedex
npm ci
```

Crie o arquivo `.env` na raiz com as chaves públicas do Supabase:

```env
VITE_SUPABASE_URL=https://<seu-projeto>.supabase.co
VITE_SUPABASE_ANON_KEY=<chave anon>
```

```bash
npm run dev
```

O Vite abre em <http://localhost:5173>. O esquema do banco está em [docs/CODEMAPS/data.md](docs/CODEMAPS/data.md)
e as migrações em [docs/sql/](docs/sql/).

> [!WARNING]
> Não coloque a chave `service_role` no `.env`. Toda variável com prefixo `VITE_` é enviada ao navegador.

## Guia rápido

| Tarefa | Caminho |
|---|---|
| Ver os Pokémon que faltam de uma região | Pokédex → **Região** → **Cartas: faltam** |
| Cadastrar várias cartas de uma vez | Câmera → **Modo lote** → **Salvar todas** |
| Montar uma arte expandida | Fichário 3×3 → uma imagem por espaço, ou **Mesclar espaços** |
| Mudar o formato de um fichário | Fichário → **Duplicar com outro formato** |
| Conferir se um deck é Standard | Deck → selos **Standard / Expanded** |
| Importar um deck do Pokémon TCG Live | Decks → **Importar deck do Pokémon TCG Live** |
| Ver o que falta de um set | Sets → set → **Faltam** |
| Encontrar trocas | Trocas → **Sugestões** |
| Imprimir a coleção | **Exportar** → PDF |

## Arquitetura

Aplicação de página única em React, sem servidor próprio. O Supabase cumpre o papel de backend, com as regras de
acesso no próprio banco.

```text
Navegador (React 19 + Vite)
  ├─ Supabase Auth       login e sessão
  ├─ Supabase Postgres   cartas, fichários, decks e trocas, com Row Level Security
  ├─ Supabase Storage    fotos das cartas, imagens dos espaços e avatares
  ├─ Edge Function       card-prices: cache de preços gravado só pelo servidor
  ├─ TCGdex API          cartas, variantes por idioma, preços e sets
  ├─ Frankfurter         câmbio diário (€ e US$ → R$)
  └─ tesseract.js        OCR da câmera, executado no navegador
```

| Camada | Tecnologia |
|---|---|
| Interface | React 19, React Router 7, Tailwind CSS 4, tema claro e escuro |
| Layout | Telas próprias para PC (duas folhas) e celular (uma folha), escolhidas pela largura ou por `?mode=pc\|mobile` |
| Dados | Supabase Postgres com Row Level Security |
| Hospedagem | Vercel |

## Privacidade e segurança

- **Privado por padrão.** Perfil, fichários, decks e lista de desejos só ficam visíveis quando o dono os marca como públicos.
- **Leitura pública controlada pelo banco.** Visitantes só leem o que é público. As políticas de Row Level Security
  garantem isso, independentemente da interface.
- **Dados de compra restritos.** Preço pago e dados de compra ficam em views acessíveis só ao dono.
- **OCR local.** A foto da câmera é processada no navegador. Só o nome e o número reconhecidos são enviados à TCGdex.
- **Sem rastreamento.** Não há analytics nem anúncios. Os serviços externos são a TCGdex e a Frankfurter.

## Documentação

| Documento | Conteúdo |
|---|---|
| [Guia do projeto](docs/README.md) | Execução local, validação das entregas e índice da documentação |
| [Arquitetura](docs/CODEMAPS/architecture.md) | Visão geral, fluxo de dados e modos de tela |
| [Frontend](docs/CODEMAPS/frontend.md) | Rotas, páginas, componentes e estado |
| [Dados](docs/CODEMAPS/data.md) | Tabelas, formato de `folhas.slots` e buckets do Storage |
| [Dependências](docs/CODEMAPS/dependencies.md) | Serviços externos, bibliotecas e scripts |
| [Migrações SQL](docs/sql/) | Alterações de banco, para revisão antes de aplicar |
| [Especificações](openspec/) | Propostas de funcionalidades (OpenSpec) |

## Desenvolvimento

```bash
npm run dev                  # servidor de desenvolvimento (porta 5173)
npm run build                # confere os tipos e gera o build de produção
npm run preview              # serve o build localmente
npm test                     # testes das regras de negócio (Node 24)
npm run test:py              # testes dos scripts de manutenção (Python 3)
```

| Convenção | Padrão |
|---|---|
| Linguagem | TypeScript estrito (`.ts`/`.tsx`) no site e nos testes; Python 3 nos scripts de manutenção |
| Estilo | Classes Tailwind e utilitários de `src/index.css`, sempre com variante `dark:` |
| Gravação | Otimista: a interface atualiza na hora e grava em seguida |
| Funcionalidades | Propostas no OpenSpec (`openspec/changes/`) antes da implementação |
| Commits | Em português, no formato `feat:` / `fix:` |

Os testes em [tests/](tests/) cobrem as regras puras: movimentação de cartas, reformatação de fichários, modelos,
decks, legalidade, mão inicial, importação do PTCGL, filtros e exportação.

## Contribuindo

1. Abra uma issue descrevendo a mudança.
2. Crie uma branch a partir da `main`.
3. Rode `npm run build` e `npm test` (e `npm run test:py` se mexer em `scripts/`) antes de abrir o pull request.

## Licença

Distribuído sob a [licença MIT](LICENSE). © 2026 Pansera.

A licença cobre o código deste repositório. Nomes, imagens e marcas de Pokémon pertencem aos seus donos, e os dados
das cartas vêm da TCGdex.

---

<p align="center"><sub>Pokémon e Pokémon TCG são marcas registradas da Nintendo, Creatures e GAME FREAK. Este é um projeto
independente de fã, sem afiliação com essas empresas. Dados das cartas fornecidos pela <a href="https://tcgdex.dev">TCGdex</a>.</sub></p>
