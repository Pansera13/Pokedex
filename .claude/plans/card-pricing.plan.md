# Plan: Valor da coleção + reconhecimento de carta por foto

**Origem**: /ecc:plan aprovado pelo usuário em 2026-12-10 ("pode sim")
**Branch**: desenvolvimento (NÃO commitar na main; nada commitado ainda)
**Complexidade**: Grande
**Fluxo**: usar ferramentas do ECC (plan → implementação → ecc:react-reviewer / ecc:security-reviewer)

## Para retomar
Leia este arquivo, veja a primeira caixa `[ ]` em "Progresso" e continue dali.
Projeto: C:\Users\lucas\Documents\Pokedex 2.0\Pokedex — Supabase project_id `aymueopgbwossrtgizxc`.
O hook "Fact-Forcing Gate" do ECC exige, antes de criar/editar arquivos, dizer: quem chama o arquivo,
que não existe outro igual, dados lidos/gravados e citar o pedido do usuário.

## Decisões
- Exibir em **R$**: EUR → BRL pela cotação diária de https://api.frankfurter.app/latest?from=EUR&to=BRL (cache 24 h no localStorage; se falhar, usa a última; sem nenhuma, mostra em €)
- Preço de mercado = `pricing.cardmarket.trend` (EUR) da TCGdex; fallback `pricing.tcgplayer.<variante>.marketPrice` (USD → converter via frankfurter from=USD)
- Valor manual em R$ (`manual_value_brl`) tem prioridade quando preenchido
- Cache de preços no Supabase (tabela `card_prices`), renovado após 24 h
- Foto enviada → OCR (mesmo do CameraScanner) → se achar carta na TCGdex, preenche coleção/raridade/idioma/notas/valor e guarda `tcgdex_id`; se não, avisa e deixa manual

## Progresso
- [x] **F1 Banco** (FEITO: migração `add_card_pricing` aplicada) (apply_migration): `cards.tcgdex_id text`, `cards.manual_value_brl numeric check (>= 0)`; tabela `card_prices (tcgdex_id text pk, eur_trend numeric, usd_market numeric, updated_at timestamptz default now())` com RLS: select para anon+authenticated, insert/update só authenticated; revoke truncate. Slots dos fichários ganham `tcgdex_id` e `manual_value_brl` no jsonb (sem migração)
- [x] **F2 `src/lib/prices.js`** (FEITO E TESTADO — exporta getRates, getCardPrices, marketBrl, unitValue, totalValue, formatBRL. Câmbio usa api.frankfurter.dev/v1 — o .app antigo está fora do ar. Teste: Dragapult ex sv06-130 = R$ 8,06; €1 = R$ 6,20): `getRates()` (EUR/USD→BRL, cache local 24 h), `getCardPrices(ids)` (lê card_prices; ids velhos/ausentes → busca TCGdex `/en/cards/{id}` campo `pricing`, até 6 em paralelo, upsert no cache), `priceBrl(priceRow, rates)`, `valueOf(card, priceMap, rates)` (manual > mercado), `totalValue(items)` (× quantity), `formatBRL`
- [x] **F3 `src/lib/cardOcr.js`** (FEITO, build não rodado ainda — exporta `recognizeCard(file)` → `{ name, number, candidates }`; candidates vêm de findCardsByNumber/Name; para obter detalhes use `fetchCardVariants`/`getCardDetails({...candidate, lang})`. PENDENTE: CameraScanner ainda tem cópia própria — unificar no fim) (plano original): extrair de `src/components/CameraScanner.jsx` (linhas ~16–95: levenshtein, extractPokemonName, extractNumberFromOcr, smartSearch + leitura tesseract) uma função `recognizeCard(imageSource)` que aceita File/Blob/HTMLImageElement/canvas e devolve candidatos; CameraScanner passa a usar o módulo sem mudar comportamento
- [ ] **F4a `getCardDetails`** (`src/lib/tcgdex.js`): já devolve `tcgdexId`; CardSearch/câmera/SlotModal passam a salvar `tcgdex_id`
- [x] **F4a** (já estava pronto: getCardDetails devolve tcgdexId)
- [x] **F4b `src/components/CardForm.jsx`** (FEITO, build ok, NÃO testado logado — readCard(file) após upload, estados tcgdexId/manualValue/reading/marketPrice, campo "Valor (R$)", formData inclui tcgdex_id e manual_value_brl; PokemonDetailPage já repassa formData para update/insert): (plano original) ao enviar foto → "Lendo carta…" → `recognizeCard` → preenche campos + `tcgdex_id`; se não achar, aviso "preencha manualmente"; campo "Valor (R$)" (`manual_value_brl`); mostra preço de mercado quando houver. `PokemonDetailPage.handleSave` grava `tcgdex_id` e `manual_value_brl`
- [x] **F4c SlotModal** (FEITO, build ok, NÃO testado logado — readCard após upload; busca TCGdex e câmera também salvam tcgdexId; campo Valor (R$) para dono, texto para visitante; slot recebe tcgdex_id e manual_value_brl via `extra`) (`src/pages/FicharioDetailPage.jsx`): mesmo fluxo da foto + campo Valor (R$) + preço de mercado; salva `tcgdex_id`/`manual_value_brl` no slot
- [x] **F5a** (FEITO, build ok) `PokemonDetailPage`/`CardList`: preço de cada carta
- [x] **F5b** (FEITO, build ok) `FicharioDetailPage`: valor total (fichários e Excesso; quantity do slot, padrão 1)
- [x] **F5c** (FEITO, build ok, não testado logado — estado `value`, efeito com `priceKey`, "Valor: R$ X (N sem preço)" no resumo) `DeckDetailPage`: valor total (deck_cards.tcgdex_id × quantity)
- [x] **F5d** (FEITO, build ok — components/CollectionValue.jsx) `ProfilePage`: valor total da coleção (cards + slots de todos os fichários do usuário) e top 10 cartas mais valiosas
- [x] **F6** (FEITO: build ok; deck público mostra valor; reviewers rodados e achados corrigidos; endurecimento docs/sql/harden_card_prices.sql APLICADO pelo usuário e conferido; teste logado ok) `npx vite build`; teste no navegador; agentes `ecc:react-reviewer` e `ecc:security-reviewer`; corrigir achados
- [x] **F7** (FEITO: docs, CameraScanner unificado, pasta openspec apagada) Atualizar `CLAUDE.md` e `docs/CODEMAPS`; apagar a pasta vazia `openspec/changes/add-card-pricing`; avisar o usuário (não commitar sem pedido)

## Riscos
- OCR erra → sempre editável, mostrar carta achada antes de salvar
- Cartas antigas por foto sem tcgdex_id → sem preço até valor manual/reenvio
- Muitas chamadas no perfil → cache 24 h + lote + limite de paralelismo
