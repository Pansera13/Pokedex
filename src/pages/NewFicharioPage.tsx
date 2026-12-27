import { useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import type { BinderTemplate } from '../components/BinderTemplatePicker'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useSession } from '../contexts/AuthContext'
import BinderTemplatePicker from '../components/BinderTemplatePicker'
import { deleteFichario } from '../lib/ficharios'
import { getSetCards } from '../lib/tcgdex'
import { REGION_ALL, regionReservations, setReservations, templatePages } from '../lib/binderTemplates'

const MAX_NAME = 100

function suggestedName(template: BinderTemplate): string {
  if (template.kind === 'region') return template.region === REGION_ALL ? 'Pokédex Nacional' : `Pokédex de ${template.region}`
  if (template.kind === 'set') return template.set?.name ?? ''
  return ''
}

// Quantos espaços o modelo reserva (set: total informado na lista; o certo vem ao criar)
function reservedCount(template: BinderTemplate): number {
  if (template.kind === 'region') return regionReservations(template.region ?? REGION_ALL).length
  if (template.kind === 'set') return template.set?.total ?? 0
  return 0
}

async function reservationsFor(template: BinderTemplate) {
  if (template.kind === 'region') return regionReservations(template.region ?? REGION_ALL)
  if (template.kind !== 'set' || !template.set) return []
  const set = await getSetCards(template.set.id)
  if (!set?.cards?.length) throw new Error('O set não foi encontrado na TCGdex.')
  return setReservations(set)
}

export default function NewFicharioPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const mode = searchParams.get('mode') || 'pc'
  const session = useSession()

  const [name, setName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [template, setTemplate] = useState<BinderTemplate>({ kind: 'blank' })
  const [isPublic, setIsPublic] = useState(false)
  const [cols, setCols] = useState(3)
  const [rows, setRows] = useState(3)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false) // trava o 2º clique antes de o botão desabilitar

  const clampCols = (v: number) => Math.max(1, Math.min(10, v))
  const clampRows = (v: number) => Math.max(1, Math.min(20, v))

  const finalName = nameTouched ? name : suggestedName(template) || name
  const reserved = reservedCount(template)
  const sheets = reserved ? Math.ceil(reserved / (cols * rows)) : 0
  const missingSet = template.kind === 'set' && !template.set

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = finalName.trim().slice(0, MAX_NAME)
    if (!trimmed) { setError('O nome é obrigatório.'); return }
    if (trimmed.startsWith('__')) { setError('O nome não pode começar com "__".'); return }
    if (missingSet) { setError('Escolha o set.'); return }
    if (submitting.current) return
    submitting.current = true
    setSaving(true)
    setError('')
    const fail = (msg: string) => { setError(msg); setSaving(false); submitting.current = false }
    let pages = []
    try {
      pages = templatePages(await reservationsFor(template), cols, rows)
    } catch (err) {
      fail(`Não foi possível montar o modelo. ${(err as Error)?.message ?? ''}`.trim())
      return
    }
    const { data, error: err } = await supabase
      .from('ficharios')
      .insert({ user_id: session.user.id, name: trimmed, is_public: isPublic, cols, rows })
      .select('id')
      .single()
    if (err) { fail('Erro ao criar fichário. Tente novamente.'); return }
    if (pages.length) {
      const { error: pagesErr } = await supabase.from('folhas').insert(pages.map((slots, position) => ({ fichario_id: data.id, position, slots })))
      if (pagesErr) {
        // Sem as folhas o modelo não serve: desfaz o fichário vazio
        const cleanupErr = await deleteFichario(data.id)
        fail(`Não foi possível criar as folhas. ${pagesErr.message}${cleanupErr ? ` O fichário vazio ficou criado: ${cleanupErr}` : ''}`)
        return
      }
    }
    navigate(`/ficharios/${data.id}?mode=${mode}`, { replace: true })
  }

  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate(`/ficharios?mode=${mode}`)} className="text-gray-400 hover:text-gray-600 transition-colors dark:text-gray-500 dark:hover:text-gray-300">
            ← Voltar
          </button>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Novo Fichário</h1>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-6">
        <form onSubmit={handleSubmit} className="w-full max-w-sm flex flex-col gap-5">

          {/* Name */}
          <div className="flex flex-col gap-1">
            <label htmlFor="binder-name" className="text-sm font-semibold text-gray-700 dark:text-gray-300">Nome</label>
            <input
              id="binder-name"
              type="text"
              value={finalName}
              maxLength={MAX_NAME}
              onChange={e => { setName(e.target.value); setNameTouched(true); setError('') }}
              placeholder="Ex: Cartas raras, Moedas…"
              className="border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40"
            />
            {error && <p role="alert" className="text-xs text-red-500 dark:text-red-400">{error}</p>}
          </div>

          <BinderTemplatePicker value={template} onChange={t => { setTemplate(t); setError('') }} disabled={saving} />

          {/* Grid format */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">Formato da folha</label>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-gray-400">Colunas</span>
                <input
                  type="number" min="1" max="10"
                  value={cols}
                  onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setCols(clampCols(v)) }}
                  onWheel={e => e.currentTarget.blur()}
                  className="w-14 border border-gray-200 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40"
                />
              </div>
              <span className="text-gray-400 font-medium dark:text-gray-500">×</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-gray-400">Linhas</span>
                <input
                  type="number" min="1" max="20"
                  value={rows}
                  onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v)) setRows(clampRows(v)) }}
                  onWheel={e => e.currentTarget.blur()}
                  className="w-14 border border-gray-200 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-violet-200 bg-white dark:border-white/15 dark:bg-[#0B1020]/55 dark:text-gray-100 dark:placeholder-white/40 dark:focus:ring-violet-500/40"
                />
              </div>
              <span className="text-xs text-gray-400 ml-1 dark:text-gray-500">= {cols * rows} espaços</span>
            </div>

            <p className="text-xs text-amber-600 dark:text-amber-400">
              O formato fica fixo depois de criar: toda folha nova seguirá esse padrão.
            </p>
            {reserved > 0 && (
              <p aria-live="polite" className="text-xs text-violet-700 dark:text-violet-300">
                {template.kind === 'set' ? 'Cerca de ' : ''}{reserved} espaços reservados → {sheets} {sheets === 1 ? 'folha' : 'folhas'} de {cols}×{rows}, com a carta genérica até você colocar a sua.
              </p>
            )}

            {/* Preview: duas folhas abertas, como um fichário real.
                Altura fixa e casas calculadas para caber (unidades cqw/cqh do container),
                assim mudar colunas/linhas não empurra o resto do formulário. */}
            <div className="superficie-vidro border border-white/90 rounded-xl p-3 backdrop-blur-md dark:border-white/10">
              <p className="text-xs text-gray-400 mb-2 dark:text-gray-500">Pré-visualização</p>
              <div
                className="h-44 flex items-center justify-center [container-type:size]"
                style={{
                  '--cell': `min(((100cqw - 18px) / 2 - 12px - ${cols - 1} * 2px) / ${cols}, (100cqh - 24px - ${rows - 1} * 2px) / ${rows} * 63 / 88)`,
                } as CSSProperties}
              >
                <div className="capa-fichario rounded-xl p-1.5 inline-flex gap-1.5">
                  {[0, 1].map(page => (
                    <div key={page} className="folha-fichario rounded-md p-1.5">
                      <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${cols}, var(--cell))`, gridAutoRows: 'calc(var(--cell) * 88 / 63)' }}>
                        {Array.from({ length: cols * rows }).map((_, i) => (
                          <div key={i} className="bolso-fichario rounded-sm" />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Visibility */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">Visibilidade</label>
            <div className="flex gap-3">
              <button
                type="button" onClick={() => setIsPublic(false)}
                className={`flex-1 py-3 rounded-xl text-sm font-semibold border-2 transition-colors ${
                  !isPublic ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'border-gray-200 superficie-vidro text-gray-500 dark:border-white/15 backdrop-blur-md dark:text-gray-400'
                }`}
              >
                🔒 Privado
              </button>
              <button
                type="button" onClick={() => setIsPublic(true)}
                className={`flex-1 py-3 rounded-xl text-sm font-semibold border-2 transition-colors ${
                  isPublic ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'border-gray-200 superficie-vidro text-gray-500 dark:border-white/15 backdrop-blur-md dark:text-gray-400'
                }`}
              >
                🌐 Público
              </button>
            </div>
          </div>

          <button
            type="submit" disabled={saving}
            className="w-full py-4 bg-violet-600 text-white font-bold rounded-2xl hover:bg-violet-700 active:scale-95 transition-all shadow disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-600"
          >
            {saving ? (template.kind === 'blank' ? 'Criando…' : 'Montando as folhas…') : 'Criar Fichário'}
          </button>
        </form>
      </div>
    </div>
  )
}
