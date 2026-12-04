/**
 * Faz upload das 1025 imagens placeholder para o bucket "placeholder-cards" no Supabase.
 * Uso: node scripts/upload-placeholders.js
 * Requer: .env com VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { config } from 'dotenv'

config()

const __dirname = dirname(fileURLToPath(import.meta.url))
const PLACEHOLDERS_DIR = join(__dirname, 'placeholders')
const BUCKET = 'placeholder-cards'
const TOTAL = 1025
const CONCURRENCY = 10

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_ANON_KEY
)

async function uploadFile(pokemonId) {
  const filePath = join(PLACEHOLDERS_DIR, `${pokemonId}.png`)
  const fileBuffer = readFileSync(filePath)
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(`${pokemonId}.png`, fileBuffer, {
      contentType: 'image/png',
      upsert: true,
    })
  if (error) throw new Error(`#${pokemonId}: ${error.message}`)
  return pokemonId
}

async function runBatch(ids) {
  return Promise.all(ids.map(uploadFile))
}

async function main() {
  const files = readdirSync(PLACEHOLDERS_DIR).filter(f => f.endsWith('.png'))
  console.log(`Encontrados ${files.length} arquivos em ${PLACEHOLDERS_DIR}`)

  let uploaded = 0
  let failed = []

  for (let i = 1; i <= TOTAL; i += CONCURRENCY) {
    const batch = []
    for (let j = i; j < i + CONCURRENCY && j <= TOTAL; j++) batch.push(j)
    try {
      await runBatch(batch)
      uploaded += batch.length
      if (uploaded % 100 === 0 || uploaded >= TOTAL) {
        console.log(`  ${uploaded}/${TOTAL} uploaded...`)
      }
    } catch (err) {
      console.error(err.message)
      failed.push(...batch)
    }
  }

  if (failed.length > 0) {
    console.error(`\nFalha em ${failed.length} uploads: ${failed.join(', ')}`)
    process.exit(1)
  }

  console.log(`\nConcluído: ${uploaded} imagens enviadas para o bucket "${BUCKET}"`)
  const url = `${process.env.VITE_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/1.png`
  console.log(`Teste de URL pública: ${url}`)
}

main()
