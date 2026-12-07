/**
 * Envia os 1025 placeholders para placeholder-cards/v2/ (caminho usado pelo app).
 * Usa scripts/placeholders e sobrescreve com as versões de scripts/placeholders-corrigidos.
 * Uso: node scripts/upload-placeholders-v2.js
 * Requer uma policy temporária de INSERT/UPDATE para anon no bucket placeholder-cards.
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync, readdirSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { config } from 'dotenv'

config()

const __dirname = dirname(fileURLToPath(import.meta.url))
const BASE_DIR = join(__dirname, 'placeholders')
const FIXED_DIR = join(__dirname, 'placeholders-corrigidos')
const BUCKET = 'placeholder-cards'
const PREFIX = 'v2'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY)

const files = readdirSync(BASE_DIR).filter(f => f.endsWith('.png'))
const fixed = new Set(existsSync(FIXED_DIR) ? readdirSync(FIXED_DIR).filter(f => f.endsWith('.png')) : [])
console.log(`${files.length} placeholders, ${fixed.size} corrigidos`)

const failed = []
for (let i = 0; i < files.length; i += 10) {
  await Promise.all(files.slice(i, i + 10).map(async f => {
    const src = fixed.has(f) ? join(FIXED_DIR, f) : join(BASE_DIR, f)
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(`${PREFIX}/${f}`, readFileSync(src), { contentType: 'image/png', upsert: true })
    if (error) failed.push(`${f}: ${error.message}`)
  }))
  if ((i + 10) % 200 === 0) console.log(`  ${Math.min(i + 10, files.length)}/${files.length}`)
}

if (failed.length > 0) {
  console.error(`Falha em ${failed.length}:\n${failed.slice(0, 20).join('\n')}`)
  process.exit(1)
}
console.log(`Concluído: ${files.length} imagens em ${BUCKET}/${PREFIX}/`)
