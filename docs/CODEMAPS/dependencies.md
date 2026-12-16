# Dependências

## Serviços externos
- Supabase: Auth, Postgres (RLS), Storage. Config via .env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
- Frankfurter (https://api.frankfurter.dev/v1): câmbio diário do BCE (€ e US$ → R$), sem chave; cache 24 h no localStorage `pokedex-cambio`
- TCGdex API (https://api.tcgdex.net/v2): gratuita, sem chave. Busca, variantes por idioma, `pricing` e `/sets/{id}` (cardCount.official, cache 7 dias em localStorage `pokedex-sets`)
- Vercel: hospedagem (vercel.json reescreve tudo para /index.html)
- PokéAPI: só no script fetch-pokemon.js, para gerar src/data/pokemon.json

## Bibliotecas
react 19, react-dom 19, react-router-dom 7, @supabase/supabase-js 2,
tesseract.js 7 (OCR no navegador, pesa no bundle: cerca de 894 kB minificado no total),
tailwindcss 4 + @tailwindcss/vite, vite 6, dotenv (scripts)

## Scripts (scripts/)
fetch-pokemon.js          gerador legado. Não sobrescreva pokemon.json sem preservar tipos e gerações.
populate-demo.js          cria conta demo e popula cartas via TCGdex
extract-placeholders.py   extrai placeholders do PDF (grade 3×3)
upload-placeholders*.js   envia placeholders ao bucket placeholder-cards (v2 é o usado)
replace-placeholders.js   apaga e reenvia todos os placeholders

## Verificação com Node 24
Use `node --test tests/*.test.js` e `npm run build`. Não há script de lint.
