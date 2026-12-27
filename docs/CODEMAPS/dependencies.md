# Dependências

## Serviços externos
- Supabase: Auth, Postgres (RLS), Storage. Config via .env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
- Frankfurter (https://api.frankfurter.dev/v1): câmbio diário do BCE (€ e US$ → R$), sem chave; cache 24 h no localStorage `pokedex-cambio`
- TCGdex API (https://api.tcgdex.net/v2): gratuita, sem chave. Busca, variantes por idioma, `pricing` e `/sets/{id}` (cardCount.official, cache 7 dias em localStorage `pokedex-sets`)
- Vercel: hospedagem (vercel.json reescreve tudo para /index.html)
- PokéAPI: na página do Pokémon (`lib/pokeapi.ts`) e no script fetch_pokemon.py, que gera src/data/pokemon.json

## Bibliotecas
react 19, react-dom 19, react-router-dom 7, @supabase/supabase-js 2,
tesseract.js 7 (OCR no navegador, pesa no bundle: cerca de 894 kB minificado no total),
tailwindcss 4 + @tailwindcss/vite, vite 6, typescript 5 (só `tsc --noEmit`; quem compila é o Vite)

## Scripts (scripts/)
Python 3, rodar da raiz do projeto (ex.: `python scripts/fetch_pokemon.py`). Lêem o .env do projeto.
supabase_rest.py          acesso mínimo ao Supabase (Auth, tabelas, Storage) e leitura do .env, só biblioteca padrão
fetch_pokemon.py          gera pokemon.json; mantém os tipos já gravados (`--out` grava em outro arquivo)
populate_demo.py          cria conta demo e popula cartas via TCGdex (senha por argumento ou DEMO_PASSWORD)
extract_placeholders.py   extrai placeholders do PDF (grade 3×3); precisa de `pip install -r scripts/requirements.txt`
upload_placeholders*.py   envia placeholders ao bucket placeholder-cards (v2 é o usado)
replace_placeholders.py   apaga e reenvia todos os placeholders da raiz do bucket (para se a pasta local não tiver 1025)
tests/                    testes sem rede (`npm run test:py`)

## Verificação
Use `npm test` (Node 24), `npm run test:py` (Python 3) e `npm run build` (inclui `npm run typecheck`). Não há script de lint.
