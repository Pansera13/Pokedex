import { useEffect, useState } from 'react'
import type { Inventory, InventoryKind } from '../lib/inventory.ts'
import { useParams } from 'react-router-dom'
import { useAuth, useSession } from '../contexts/AuthContext'
import { loadInventory } from '../lib/inventory'
import { formatBRL } from '../lib/prices'
import { cardThumb } from '../lib/images'

const KINDS: InventoryKind[] = ['colecao', 'fichario', 'deck']
const isKind = (k: string | undefined): k is InventoryKind => KINDS.includes(k as InventoryKind)

type PrintState = { status: 'loading' } | { status: 'error'; message: string } | ({ status: 'ok' } & Inventory)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const IMAGES_DEFAULT_MAX = 150 // acima disso a página começa sem imagens (mais leve para imprimir)
const CELL = 'px-2 py-1 border-b border-gray-200 align-top dark:border-white/10 print:border-gray-300'

const formatDate = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR') : '')

// Página para imprimir ou salvar em PDF (inventário / seguro). Fora do menu do topo para não sair na impressão.
// /imprimir/colecao · /imprimir/fichario/:id · /imprimir/deck/:id
export default function PrintInventoryPage() {
  const { kind, id } = useParams()
  const { profile } = useAuth()
  const session = useSession()
  const userId = session.user.id
  const [state, setState] = useState<PrintState>({ status: 'loading' })
  const [showImages, setShowImages] = useState(true)

  useEffect(() => {
    if (!isKind(kind) || (kind === 'colecao' ? id : !UUID.test(id ?? ''))) { setState({ status: 'error', message: 'Endereço inválido.' }); return }
    let cancelled = false
    setState({ status: 'loading' })
    loadInventory(kind, id, userId)
      .then(data => {
        if (cancelled) return
        setShowImages(data.rows.length <= IMAGES_DEFAULT_MAX)
        setState({ status: 'ok', ...data })
      })
      .catch(err => {
        if (cancelled) return
        // Erros nossos (ex.: "Só o dono…") aparecem; os do banco viram uma mensagem simples
        const ours = err instanceof Error && !('code' in err)
        setState({ status: 'error', message: ours ? err.message : 'Verifique a conexão e tente de novo.' })
      })
    return () => { cancelled = true }
  }, [kind, id, userId])

  useEffect(() => {
    if (state.status !== 'ok') return
    const previous = document.title
    document.title = `Inventário · ${state.title}` // vira o nome sugerido do PDF
    return () => { document.title = previous }
  }, [state])

  if (state.status === 'loading') return <p role="status" className="p-6 text-sm text-gray-500 bg-white min-h-screen dark:bg-[#0B1020] dark:text-gray-400">Montando o inventário…</p>
  if (state.status === 'error') return <p role="alert" className="p-6 text-sm text-red-500 bg-white min-h-screen dark:bg-[#0B1020] dark:text-red-400">Não foi possível montar o inventário. {state.message}</p>

  const { title, rows, total, semPreco, semCotacao } = state
  const cards = rows.reduce((sum, r) => sum + r.quantity, 0)
  const paid = rows.reduce((sum, r) => sum + (r.paid == null ? 0 : Number(r.paid) * r.quantity), 0)
  const today = new Date().toLocaleDateString('pt-BR')

  return (
    <div className="min-h-screen bg-white text-gray-900 p-6 dark:bg-[#0B1020] dark:text-gray-100 print:bg-white print:text-black print:p-0">
      <div className="flex flex-wrap items-center gap-2 mb-4 print:hidden">
        <button type="button" onClick={() => window.print()}
          className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600">
          Imprimir / Salvar como PDF
        </button>
        <label className="text-sm flex items-center gap-2 text-gray-700 dark:text-gray-300">
          <input type="checkbox" checked={showImages} onChange={e => setShowImages(e.target.checked)} />
          Mostrar imagens das cartas
        </label>
        <p className="text-xs text-gray-500 dark:text-gray-400 w-full">Na janela de impressão, escolha “Salvar como PDF” no lugar da impressora.</p>
      </div>

      <header className="mb-4">
        <h1 className="text-xl font-bold">Inventário · {title}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 print:text-gray-700">
          {profile?.display_name ? `${profile.display_name} · ` : ''}gerado em {today} · {cards} carta(s)
        </p>
        <p className="text-sm mt-1">
          <strong>Valor estimado: {formatBRL(total)}</strong>
          {semPreco > 0 && <span className="text-gray-600 dark:text-gray-400 print:text-gray-700"> ({semPreco} carta(s) sem preço na TCGdex)</span>}
          {semCotacao > 0 && <span className="block text-amber-700 dark:text-amber-300 print:text-gray-700">{semCotacao} carta(s) ainda sem cotação consultada; o valor real é maior. Gere de novo daqui a alguns minutos para completar.</span>}
          {paid > 0 && <span> · Total pago: {formatBRL(paid)}</span>}
        </p>
      </header>

      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="text-left bg-gray-50 dark:bg-white/5 print:bg-gray-100">
            {showImages && <th className={CELL} scope="col"><span className="sr-only">Imagem</span></th>}
            <th className={CELL} scope="col">Carta</th>
            <th className={CELL} scope="col">Coleção · nº</th>
            <th className={CELL} scope="col">Idioma</th>
            <th className={CELL} scope="col">Estado</th>
            <th className={`${CELL} text-right`} scope="col">Qtd</th>
            <th className={`${CELL} text-right`} scope="col">Valor un.</th>
            <th className={`${CELL} text-right`} scope="col">Total</th>
            <th className={`${CELL} text-right`} scope="col">Pago (un.)</th>
            <th className={CELL} scope="col">Compra</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.where}-${i}`} className="break-inside-avoid">
              {showImages && (
                <td className={`${CELL} w-10`}>
                  {r.image_url && <img src={cardThumb(r.image_url, 40)} alt="" loading="eager" className="w-9 aspect-[63/88] object-contain" />}
                </td>
              )}
              <td className={CELL}>
                <span className="font-semibold">{r.name}</span>
                <span className="block text-[10px] text-gray-500 dark:text-gray-400 print:text-gray-600">{r.where}</span>
              </td>
              <td className={CELL}>{[r.collection, r.number].filter(Boolean).join(' · ')}</td>
              <td className={CELL}>{r.language}</td>
              <td className={CELL}>{[r.condition, r.grading].filter(Boolean).join(' · ')}</td>
              <td className={`${CELL} text-right tabular-nums`}>{r.quantity}</td>
              <td className={`${CELL} text-right tabular-nums`}>{formatBRL(r.value)}</td>
              <td className={`${CELL} text-right tabular-nums`}>{r.value == null ? '—' : formatBRL(r.value * r.quantity)}</td>
              <td className={`${CELL} text-right tabular-nums`}>{r.paid == null ? '' : formatBRL(Number(r.paid))}</td>
              <td className={CELL}>{formatDate(r.paidAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-4 text-[10px] text-gray-500 dark:text-gray-400 print:text-gray-600">
        Valores estimados: valor manual quando informado; senão o preço de mercado da TCGdex convertido para reais na data de geração.
        Não é uma avaliação profissional.
      </p>
    </div>
  )
}
