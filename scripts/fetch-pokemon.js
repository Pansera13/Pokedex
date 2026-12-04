/**
 * Gera src/data/pokemon.json com id, name e region dos 1025 Pokemon.
 * Usa a PokéAPI para nomes e deriva região pelo número da Pokédex.
 * Uso: node scripts/fetch-pokemon.js
 */

import { writeFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function getRegion(id) {
  if (id <= 151)  return 'Kanto'
  if (id <= 251)  return 'Johto'
  if (id <= 386)  return 'Hoenn'
  if (id <= 493)  return 'Sinnoh'
  if (id <= 649)  return 'Unova'
  if (id <= 721)  return 'Kalos'
  if (id <= 809)  return 'Alola'
  if (id <= 905)  return 'Galar'
  return 'Paldea'
}

function capitalize(str) {
  return str
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

async function fetchAll() {
  console.log('Buscando lista de 1025 Pokemon da PokéAPI...')
  const res = await fetch('https://pokeapi.co/api/v2/pokemon?limit=1025&offset=0')
  if (!res.ok) throw new Error(`PokéAPI error: ${res.status}`)
  const data = await res.json()

  const pokemon = data.results.map((p, idx) => ({
    id: idx + 1,
    name: capitalize(p.name),
    region: getRegion(idx + 1),
  }))

  const outDir = join(__dirname, '..', 'src', 'data')
  mkdirSync(outDir, { recursive: true })
  const outPath = join(outDir, 'pokemon.json')
  writeFileSync(outPath, JSON.stringify(pokemon, null, 2), 'utf-8')

  console.log(`Salvo em ${outPath}`)
  console.log(`Total: ${pokemon.length} Pokemon`)
  console.log(`Primeiro: #${pokemon[0].id} ${pokemon[0].name} (${pokemon[0].region})`)
  console.log(`Último:   #${pokemon[1024].id} ${pokemon[1024].name} (${pokemon[1024].region})`)

  const regions = [...new Set(pokemon.map(p => p.region))]
  console.log(`Regiões: ${regions.join(', ')}`)
}

fetchAll().catch(err => { console.error(err); process.exit(1) })
