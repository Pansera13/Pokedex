/**
 * Cria uma conta demo e popula com a melhor carta disponível no TCGdex
 * para cada um dos 1025 Pokémon.
 *
 * Usage:
 *   node scripts/populate-demo.js
 *   node scripts/populate-demo.js demo@exemplo.com senha123
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const pokemonData = JSON.parse(readFileSync(join(__dir, '../src/data/pokemon.json'), 'utf8'))

const SUPABASE_URL  = 'https://aymueopgbwossrtgizxc.supabase.co'
const SUPABASE_KEY  = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF5bXVlb3BnYndvc3NydGdpenhjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NzAzNDEsImV4cCI6MjExMjI0NjM0MX0.FqHLPM40PhAG9btJZfhRFv_vV_QNcnd7DdHqOTPm2Q4'
const API           = 'https://api.tcgdex.net/v2'

const DEMO_EMAIL    = process.argv[2] ?? 'demo@pokedex.com'
const DEMO_PASSWORD = process.argv[3] ?? 'Demo@123456'
const DEMO_NAME     = 'Demo Pokédex'

// Prioridade de geração (mais alto = mais recente / melhor)
const GEN_SCORE = {
  sv: 8, swsh: 7, sm: 6, xy: 5, bw: 4, hgss: 3, dp: 2, ex: 1,
}
function genScore(cardId) {
  const id = cardId.toLowerCase()
  for (const [prefix, score] of Object.entries(GEN_SCORE)) {
    if (id.startsWith(prefix)) return score
  }
  return 0
}

async function apiFetch(path, retries = 3) {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(`${API}${path}`)
      if (res.status === 404) return null
      if (!res.ok) throw new Error(String(res.status))
      return res.json()
    } catch {
      if (attempt < retries - 1) await sleep(800 * (attempt + 1))
    }
  }
  return null
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

function matchesPokemon(cardName, pokemonName) {
  const cn = cardName.toLowerCase()
  const pn = pokemonName.toLowerCase()
  return cn === pn || cn.startsWith(pn + ' ') || cn.startsWith(pn + '-')
}

function pickBest(cards, pokemonName) {
  const matches = cards.filter(c => c.image && matchesPokemon(c.name ?? '', pokemonName))
  if (!matches.length) return null
  // Mais recente primeiro; empate → localId numérico maior (special cards têm número alto)
  matches.sort((a, b) => {
    const gd = genScore(b.id) - genScore(a.id)
    if (gd !== 0) return gd
    return (parseInt(b.localId) || 0) - (parseInt(a.localId) || 0)
  })
  return matches[0]
}

// ─── Main ──────────────────────────────────────────────────────────────────────

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

// 1. Autenticar
process.stdout.write('Conectando à conta demo… ')
let { data: signIn, error: signInErr } = await supabase.auth.signInWithPassword({
  email: DEMO_EMAIL, password: DEMO_PASSWORD,
})

if (signInErr) {
  process.stdout.write('conta não existe, criando… ')
  const { data: signUp, error: signUpErr } = await supabase.auth.signUp({
    email: DEMO_EMAIL, password: DEMO_PASSWORD,
    options: { data: { display_name: DEMO_NAME } },
  })
  if (signUpErr) { console.error('\nErro:', signUpErr.message); process.exit(1) }
  signIn = signUp
}

if (!signIn?.session) {
  console.error('\nSem sessão — confirme que "Email Confirmations" está desabilitado no Supabase Auth Settings.')
  process.exit(1)
}

console.log(`OK (${signIn.session.user.email})`)

// 2. Buscar coleções uma vez só (para preencher o campo collection)
process.stdout.write('Baixando lista de coleções TCGdex… ')
const rawSets = await apiFetch('/en/sets') ?? []
const setMap  = Object.fromEntries(rawSets.map(s => [s.id, s.name]))
console.log(`${rawSets.length} coleções`)

// 3. Para cada Pokémon, buscar melhor carta
const toInsert = []
const total    = pokemonData.length

console.log(`\nBuscando melhor carta para ${total} Pokémon:\n`)

for (let i = 0; i < pokemonData.length; i++) {
  const pkmn = pokemonData[i]
  const pad  = `[${String(i + 1).padStart(4)}/${total}]`
  process.stdout.write(`\r${pad} ${pkmn.name.padEnd(20)} `)

  const results = await apiFetch(`/en/cards?name=${encodeURIComponent(pkmn.name)}`)
  const best    = results ? pickBest(results, pkmn.name) : null

  if (best) {
    const setId     = best.id.slice(0, best.id.length - best.localId.length - 1)
    const setName   = setMap[setId] ?? setId
    const totalCards = rawSets.find(s => s.id === setId)?.cardCount?.official ?? null
    toInsert.push({
      pokemon_id:  pkmn.id,
      image_url:   `${best.image}/high.webp`,
      collection:  setName,
      language:    'EN',
      rarity:      null,
      notes:       `${best.localId}/${totalCards ?? '?'}`,
      is_featured: true,
    })
  }

  // Throttle gentil para não sobrecarregar a TCGdex
  await sleep(80)
}

console.log(`\n\nEncontradas: ${toInsert.length}/${total} cartas`)

// 4. Inserir em lotes no Supabase
console.log('Inserindo no Supabase…')
const BATCH = 50
let inserted = 0

for (let i = 0; i < toInsert.length; i += BATCH) {
  const batch = toInsert.slice(i, i + BATCH)
  const { error } = await supabase.from('cards').insert(batch)
  if (error) {
    console.error(`\nErro no batch ${i}–${i + BATCH}: ${error.message}`)
  } else {
    inserted += batch.length
  }
  process.stdout.write(`\r${inserted}/${toInsert.length} inseridas`)
}

console.log(`\n\nConcluído! ${inserted} cartas adicionadas à conta ${DEMO_EMAIL}`)
