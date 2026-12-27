import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getEnglishCard } from '../lib/tcgdex'
import { tcgdexRefOf } from '../lib/prices'
import { cardThumb } from '../lib/images'
import { chanceOfBasic, drawOpeningHand, HAND_SIZE } from '../lib/openingHand'
import type { OpeningHand } from '../lib/openingHand.ts'
import type { DeckCard } from '../lib/decks.ts'

type HandEntry = DeckCard & { basic: boolean | null }
type BasicFlags = Map<string, boolean | null>

const percent = (n: number) => n.toLocaleString('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Estágio de cada Pokémon do deck pela TCGdex (o deck não guarda): true = Básico, false = não, null = não verificado
async function basicFlags(cards: DeckCard[]): Promise<BasicFlags> {
  const entries = await Promise.all(cards.map(async (c): Promise<[string, boolean | null]> => {
    if (c.category !== 'Pokemon') return [c.id, false]
    const ref = c.tcgdex_id ?? tcgdexRefOf(c)
    if (!ref) return [c.id, null]
    try {
      const info = await getEnglishCard(ref)
      return [c.id, info ? info.stage === 'Basic' : null]
    } catch {
      return [c.id, null]
    }
  }))
  return new Map(entries)
}

// "Comprar mão": 7 cartas sorteadas do deck (com mulligan automático) e a chance de começar com um Básico
// cards: retrato do deck na hora de abrir (não muda com a releitura automática da página)
export default function OpeningHandDialog({ cards, onClose }: { cards: DeckCard[]; onClose: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [flags, setFlags] = useState<BasicFlags | null>(null)
  const [draw, setDraw] = useState<OpeningHand<HandEntry> | null>(null)
  const [drawCount, setDrawCount] = useState(0) // muda o texto falado a cada mão nova
  const [attempt, setAttempt] = useState(0) // "Tentar de novo" quando a TCGdex não responde

  const withBasic: HandEntry[] | null = flags ? cards.map(c => ({ ...c, basic: flags.get(c.id) ?? null })) : null
  const total = cards.reduce((s, c) => s + c.quantity, 0)
  const basics = withBasic ? withBasic.filter(c => c.basic === true).reduce((s, c) => s + c.quantity, 0) : 0
  const unknown = withBasic ? withBasic.filter(c => c.basic === null).reduce((s, c) => s + c.quantity, 0) : 0
  const chance = withBasic ? chanceOfBasic(total, basics) : null
  const pokemon = cards.filter(c => c.category === 'Pokemon')
  // Nenhum Pokémon verificado: a TCGdex não respondeu (não é "deck sem Básico")
  const failed = withBasic && pokemon.length > 0 && pokemon.every(c => flags?.get(c.id) === null)

  // Estágios pela TCGdex; a primeira mão sai assim que eles chegam
  useEffect(() => {
    let cancelled = false
    setFlags(null)
    setDraw(null)
    basicFlags(cards).then(map => {
      if (cancelled) return
      setFlags(map)
      setDraw(drawOpeningHand(cards.map(c => ({ ...c, basic: map.get(c.id) ?? null }))))
      setDrawCount(n => n + 1)
    })
    return () => { cancelled = true }
  }, [cards, attempt])

  function drawAgain() {
    if (!withBasic) return
    setDraw(drawOpeningHand(withBasic))
    setDrawCount(n => n + 1)
  }

  // Foco no "Fechar" ao abrir, Esc fecha, Tab fica dentro da janela; ao fechar o foco volta a quem abriu
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return }
      if (e.key !== 'Tab' || !boxRef.current) return
      const items = [...boxRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      else if (!boxRef.current.contains(document.activeElement)) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus?.() }
  }, [])

  let summary
  if (!withBasic) summary = 'Verificando os Pokémon Básicos…'
  else if (failed) summary = 'A TCGdex não respondeu; não deu para saber quais Pokémon são Básicos.'
  else if (chance == null) summary = `O deck precisa de pelo menos ${HAND_SIZE} cartas.`
  else summary = <>Chance de ter ao menos 1 Básico: <strong>{percent(chance)}</strong> ({basics} {basics === 1 ? 'Básico' : 'Básicos'} em {total} cartas)</>

  let result = null
  if (draw && !failed) {
    const outcome = draw.noBasics ? 'O deck não tem Pokémon Básico conhecido: esta mão não pode começar.'
      : draw.capped ? `Nenhum Básico em ${draw.mulligans} mulligans seguidos; compre de novo.`
      : draw.mulligans === 0 ? 'Mão com Pokémon Básico.'
      : `${draw.mulligans} ${draw.mulligans === 1 ? 'mulligan' : 'mulligans'} até vir um Básico.`
    result = `Mão ${drawCount}: ${outcome}`
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="hand-title" className="card-por-do-sol rounded-2xl w-full max-w-3xl p-5 sm:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="hand-title" className="text-lg font-bold text-gray-900 dark:text-gray-100">Mão inicial</h2>
            <p aria-live="polite" className="text-sm text-gray-600 dark:text-gray-300">{summary}</p>
            {unknown > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{unknown} {unknown === 1 ? 'Pokémon não verificado' : 'Pokémon não verificados'} (sem dado da TCGdex); a chance pode ser maior.</p>}
          </div>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Fechar" className="text-gray-400 hover:text-gray-600 text-xl leading-none dark:text-gray-500 dark:hover:text-gray-300">×</button>
        </div>

        {/* Região sempre presente: o leitor de tela anuncia cada mão nova ("Mão 3: …") */}
        <p role="status" className="text-sm font-semibold text-gray-800 dark:text-gray-200 empty:hidden">{result}</p>
        {failed && (
          <button type="button" onClick={() => setAttempt(n => n + 1)} className="self-start text-sm font-semibold text-violet-700 underline dark:text-violet-300">
            Tentar de novo
          </button>
        )}
        {draw && !failed && (
          <>
            <ul aria-label="Cartas da mão" className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {draw.hand.map((c, i) => (
                <li key={i} className="flex flex-col gap-1">
                  <div className={`relative rounded-lg overflow-hidden bg-white shadow-sm aspect-[63/88] dark:bg-[#161A2E] ${c.basic ? 'ring-2 ring-emerald-500' : ''}`}>
                    {c.image_url
                      ? <img src={cardThumb(c.image_url, 140)} alt={c.name} className="w-full h-full object-contain" />
                      : <span className="absolute inset-0 flex items-center justify-center p-1 text-[10px] text-gray-500 text-center">{c.name}</span>}
                  </div>
                  {c.basic && <span className="self-start rounded px-1.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Básico</span>}
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex gap-3">
          <button type="button" onClick={drawAgain} disabled={!withBasic || chance == null || !!failed}
            className="flex-1 py-2.5 text-white font-semibold rounded-xl disabled:opacity-50 bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600">
            🎲 Comprar de novo
          </button>
          <button type="button" onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/10">
            Fechar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
