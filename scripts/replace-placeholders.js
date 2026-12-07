/**
 * Apaga TODAS as imagens do bucket "placeholder-cards" e envia de novo as 1025 de scripts/placeholders.
 * Uso: node scripts/replace-placeholders.js
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { config } from 'dotenv'

config()

const __dirname = dirname(fileURLToPath(import.meta.url))
const DIR = join(__dirname, 'placeholders')
const BUCKET = 'placeholder-cards'
const TOTAL = 1025

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_ANON_KEY
)

const localFiles = readdirSync(DIR).filter(f => f.endsWith('.png'))
if (localFiles.length !== TOTAL) {
  console.error(`Esperava ${TOTAL} imagens em ${DIR}, encontrei ${localFiles.length}. Parando antes de apagar.`)
  process.exit(1)
}

// 1. Listar tudo que existe no bucket
const existing = []
for (let offset = 0; ; offset += 1000) {
  const { data, error } = await supabase.storage.from(BUCKET).list('', { limit: 1000, offset })
  if (error) {
    console.error(`Erro ao listar: ${error.message}`)
    process.exit(1)
  }
  existing.push(...data.filter(o => o.id).map(o => o.name))
  if (data.length < 1000) break
}
console.log(`${existing.length} arquivos no bucket`)

// 2. Apagar tudo
let removedCount = 0
for (let i = 0; i < existing.length; i += 100) {
  const { data, error } = await supabase.storage.from(BUCKET).remove(existing.slice(i, i + 100))
  if (error) {
    console.error(`Erro ao apagar: ${error.message}`)
    process.exit(1)
  }
  removedCount += data.length
}
console.log(`Apagados: ${removedCount}/${existing.length}`)
if (removedCount < existing.length) {
  console.error('Nem tudo foi apagado (provavelmente falta policy de DELETE no bucket). Parando.')
  process.exit(1)
}

// 3. Enviar tudo de novo
const failed = []
for (let i = 0; i < localFiles.length; i += 10) {
  await Promise.all(localFiles.slice(i, i + 10).map(async f => {
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(f, readFileSync(join(DIR, f)), { contentType: 'image/png' })
    if (error) failed.push(`${f}: ${error.message}`)
  }))
  if ((i + 10) % 100 === 0) console.log(`  ${Math.min(i + 10, localFiles.length)}/${localFiles.length} enviados...`)
}

if (failed.length > 0) {
  console.error(`Falha em ${failed.length} uploads:\n${failed.slice(0, 20).join('\n')}`)
  process.exit(1)
}
console.log(`Concluído: ${localFiles.length} imagens enviadas`)
