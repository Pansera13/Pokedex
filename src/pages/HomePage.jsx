import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import CameraScanner from '../components/CameraScanner'
import CardZoomViewer from '../components/CardZoomViewer'
import { useAuth } from '../contexts/AuthContext'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { useCollection } from '../hooks/useCollection'
import { useMode } from '../hooks/useMode'
import { cardThumb } from '../lib/images'
import { pokedexProgress } from '../lib/stats'
import { supabase } from '../lib/supabase'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })
const number = n => n?.toLocaleString('pt-BR') ?? '—'
const icons = {
  cards: 'M8 5h12v16H8z M5 18H3V2h12',
  dex: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  binders: 'M3 3h6v18H3z M9 3h6v18H9z M17 4l4 16 M6 16v1m6-1v1',
  decks: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  extra: 'M3 9V8a3 3 0 0 1 3-3h14m-4-4 4 4-4 4 M21 15v1a3 3 0 0 1-3 3H4m4 4-4-4 4-4',
  camera: 'M3 6h5l2-3h4l2 3h5v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
}

function Icon({ name }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
  )
}

function ModePicker({ mode }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('mode')
  const selected = ['pc', 'mobile'].includes(requested) ? requested : 'auto'
  function choose(value) {
    const next = new URLSearchParams(params)
    if (value === 'auto') next.delete('mode')
    else next.set('mode', value)
    setParams(next, { replace: true })
  }
  return (
    <div role="group" aria-label="Modo de visualização" className="inline-flex rounded-xl bg-white/75 dark:bg-black/25 p-1 text-sm font-semibold">
      {['auto', 'pc', 'mobile'].map(value => (
        <button key={value} onClick={() => choose(value)} aria-pressed={selected === value}
          className="px-3 py-2 rounded-lg aria-pressed:bg-violet-700 aria-pressed:text-white hover:bg-violet-100 dark:hover:bg-white/10 dark:aria-pressed:bg-violet-600">
          {value === 'auto' ? `Auto · ${mode === 'pc' ? 'PC' : 'Celular'}` : value === 'pc' ? 'PC' : 'Celular'}
        </button>
      ))}
    </div>
  )
}

async function countDecks(userId) {
  const { count, error } = await supabase.from('decks').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  if (error) throw error
  return count
}

function useDeckCount(userId) {
  const [count, setCount] = useState(null)
  useEffect(() => {
    let cancelled = false
    countDecks(userId).then(n => { if (!cancelled) setCount(n) })
      .catch(() => { if (!cancelled) setCount('Indisponível') })
    return () => { cancelled = true }
  }, [userId])
  useAutoRefresh(async ({ isStale }) => {
    const n = await countDecks(userId)
    if (!isStale()) setCount(n)
  }, { key: userId })
  return count
}

function RecentCards({ cards }) {
  const [zoom, setZoom] = useState(null)
  if (!cards.length) return <p className="text-sm text-gray-600 dark:text-gray-300">Ainda não há cartas com data de inclusão.</p>
  return (
    <>
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-6">
        {cards.map(card => (
          <li key={card.key} className="min-w-0">
            <button disabled={!card.image_url} onClick={() => setZoom(card)} aria-label={`Ampliar ${card.label}`}
              className="w-full aspect-[63/88] grid place-items-center rounded-lg bg-black/5 dark:bg-white/5 shadow-md overflow-hidden enabled:cursor-zoom-in motion-safe:transition-transform enabled:hover:-translate-y-1">
              {card.image_url
                ? <img src={cardThumb(card.image_url, 160)} alt="" className="w-full h-full object-contain" />
                : <Icon name="cards" />}
            </button>
            <p className="mt-3 text-sm font-bold truncate" title={card.label}>{card.label}</p>
            <p className="truncate text-xs text-gray-600 dark:text-gray-300" title={card.where}>{card.where}</p>
            <time className="text-xs text-gray-600 dark:text-gray-300" dateTime={card.created_at}>{dateFormat.format(new Date(card.created_at))}</time>
          </li>
        ))}
      </ul>
      {zoom && <CardZoomViewer src={zoom.image_url} alt={zoom.label} onClose={() => setZoom(null)} />}
    </>
  )
}

export default function HomePage() {
  const { session } = useAuth()
  return <Dashboard key={session.user.id} userId={session.user.id} />
}

function Dashboard({ userId }) {
  const mode = useMode()
  const navigate = useNavigate()
  const collection = useCollection(userId)
  const decks = useDeckCount(userId)
  const [scanning, setScanning] = useState(false)
  const [warning, setWarning] = useState('')
  const summary = useMemo(() => {
    if (collection.status !== 'ok') return null
    const { items } = collection
    return {
      total: items.reduce((sum, card) => sum + card.quantity, 0),
      dex: pokedexProgress(items),
      recent: items.filter(c => Number.isFinite(Date.parse(c.created_at)))
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 6),
    }
  }, [collection])

  function openScanner() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setWarning('Câmera indisponível. Abra o site em uma conexão segura e confira as permissões do navegador.')
      return
    }
    setWarning('')
    setScanning(true)
  }

  function scanned(prefill) {
    setScanning(false)
    if (prefill?.pokemonId) navigate(`/pokemon/${prefill.pokemonId}`, { state: { prefill } })
    else setWarning('Não foi possível identificar o Pokémon. Tente escanear novamente.')
  }

  const binders = `/ficharios?mode=${mode}`
  const metrics = [
    ['cards', 'Total de cartas', number(summary?.total), '/perfil', 'text-blue-700 dark:text-blue-300'],
    ['dex', 'Pokédex', summary ? number(summary.dex.pct) + '%' : '—', '/' + mode, 'text-violet-700 dark:text-violet-300'],
    ['binders', 'Fichários', number(collection.binderCount), binders, 'text-teal-700 dark:text-teal-300'],
    ['decks', 'Decks', number(decks), '/decks', 'text-rose-700 dark:text-rose-300'],
  ]
  const shortcuts = [['binders', 'Fichários', binders], ['decks', 'Decks', '/decks'], ['extra', 'Excesso', `/excesso?mode=${mode}`]]
  const action = 'flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm shadow-sm transition-colors'
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-6 text-gray-900 dark:text-gray-100">
      <header className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Minha coleção</h1>
        <ModePicker mode={mode} />
      </header>
      <section aria-label="Resumo" className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {metrics.map(([icon, label, value, to, color]) => (
          <Link key={icon} to={to} className="rounded-2xl p-3 sm:p-4 lg:p-5 bg-white/85 dark:bg-slate-900/80 shadow-sm hover:shadow-md">
            <h2 className={`flex items-center gap-1 sm:gap-2 font-semibold text-xs min-[380px]:text-sm ${color}`}><Icon name={icon} />{label}</h2>
            <p className={`mt-3 font-bold tracking-tight tabular-nums ${value.length > 9 ? 'text-base' : 'text-3xl'}`}>{value}</p>
            {icon === 'dex' && summary && (
              <>
                <div className="my-1.5 h-1.5 rounded-full bg-violet-100 dark:bg-white/15 overflow-hidden">
                  <div className="h-full bg-violet-600 dark:bg-violet-400" style={{ width: summary.dex.pct + '%' }} />
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-300">{summary.dex.owned} de {number(summary.dex.total)} Pokémon</p>
              </>
            )}
          </Link>
        ))}
      </section>
      <nav aria-label="Atalhos" className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {shortcuts.map(([icon, label, to]) => (
          <Link key={icon} to={to} className={`${action} bg-white/75 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20`}><Icon name={icon} />{label}</Link>
        ))}
        <button onClick={openScanner} className={`${action} bg-violet-700 hover:bg-violet-800 text-white dark:bg-violet-600 dark:hover:bg-violet-700`}><Icon name="camera" />Câmera</button>
      </nav>
      {warning && <p role="alert">{warning}</p>}
      <section className="rounded-2xl p-4 sm:p-6 bg-white/85 dark:bg-slate-900/80 shadow-sm">
        <h2 className="text-lg font-bold mb-4">Últimas cartas adicionadas</h2>
        {summary ? <RecentCards cards={summary.recent} /> : collection.status === 'error'
          ? <p role="alert">Não foi possível carregar sua coleção. <button className="underline" onClick={() => window.location.reload()}>Tentar novamente</button></p>
          : <p role="status">Carregando coleção…</p>}
      </section>
      {scanning && <CameraScanner onCardScanned={scanned} onClose={() => setScanning(false)} />}
    </div>
  )
}
