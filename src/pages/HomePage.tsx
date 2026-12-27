import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Mode } from '../hooks/useMode.ts'
import type { CollectionEntry } from '../hooks/useCollection.ts'
import type { CollectionValueState } from '../hooks/useCollectionValue.ts'
import type { PokedexProgress } from '../lib/stats.ts'
import type { CardDetails } from '../lib/tcgdex.ts'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import CameraScanner from '../components/CameraScanner'
import { POKEDEX_DESTINATION } from '../lib/batchSave'
import CardZoomViewer from '../components/CardZoomViewer'
import ProgressRing from '../components/ProgressRing'
import { useAuth, useSession } from '../contexts/AuthContext'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { useCollection } from '../hooks/useCollection'
import { useCollectionValue } from '../hooks/useCollectionValue'
import { useMode } from '../hooks/useMode'
import { cardThumb } from '../lib/images'
import { formatBRL } from '../lib/prices'
import { pokedexProgress } from '../lib/stats'
import { supabase } from '../lib/supabase'

const RECENT_MAX = 6
const COUNT_UP_MS = 700
const number = (n: unknown) => (typeof n === 'number' ? n.toLocaleString('pt-BR') : '—')
const percent = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const relative = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
const DAY = 24 * 60 * 60 * 1000

// "hoje", "ontem", "há 3 dias", "há 2 semanas"…
function whenAdded(iso: string) {
  const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
  const days = Math.round((startOfDay(Date.now()) - startOfDay(Date.parse(iso))) / DAY) // dias de calendário
  if (days < 7) return relative.format(-Math.max(0, days), 'day')
  if (days < 30) return relative.format(-Math.round(days / 7), 'week')
  if (days < 365) return relative.format(-Math.round(days / 30), 'month')
  return relative.format(-Math.round(days / 365), 'year')
}

const icons: Record<string, string> = {
  cards: 'M8 5h12v16H8z M5 18H3V2h12',
  dex: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  binders: 'M3 3h6v18H3z M9 3h6v18H9z M17 4l4 16 M6 16v1m6-1v1',
  decks: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  extra: 'M3 9V8a3 3 0 0 1 3-3h14m-4-4 4 4-4 4 M21 15v1a3 3 0 0 1-3 3H4m4 4-4-4 4-4',
  camera: 'M3 6h5l2-3h4l2 3h5v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
  )
}

// Cor de cada área do painel (claro e escuro)
const TONES: Record<string, { bar: string; chip: string }> = {
  sky: { bar: 'from-sky-400 to-blue-600', chip: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  teal: { bar: 'from-emerald-400 to-teal-600', chip: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  rose: { bar: 'from-pink-400 to-rose-600', chip: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  amber: { bar: 'from-amber-300 to-orange-500', chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
}

const prefersLessMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Número que sobe até o valor ao aparecer (e ao mudar, a partir do anterior)
function useCountUp(target: number) {
  const [value, setValue] = useState(0)
  const current = useRef(0)
  useEffect(() => {
    if (typeof target !== 'number' || !Number.isFinite(target)) return
    if (prefersLessMotion()) { current.current = target; setValue(target); return }
    const from = current.current
    let frame = 0
    let start
    const step = (time: number) => {
      start ??= time
      const progress = Math.min(1, (time - start) / COUNT_UP_MS)
      const next = from + (target - from) * (1 - (1 - progress) ** 3)
      current.current = next
      setValue(next)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return value
}

// Valor animado na tela; o leitor de tela lê o valor final
function Animated({ value, format = (n: number) => number(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const shown = useCountUp(value)
  if (typeof value !== 'number') return <>—</>
  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}

const Skeleton = ({ className = '', tone = 'bg-black/10 dark:bg-white/10' }) => <span className={`block motion-safe:animate-pulse rounded-xl ${tone} ${className}`} />

function ModePicker({ mode }: { mode: Mode }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('mode')
  const selected = requested === 'pc' || requested === 'mobile' ? requested : 'auto'
  function choose(value: string) {
    const next = new URLSearchParams(params)
    if (value === 'auto') next.delete('mode')
    else next.set('mode', value)
    setParams(next, { replace: true })
  }
  return (
    <div role="group" aria-label="Modo de visualização" className="inline-flex rounded-xl bg-black/20 p-1 text-xs font-semibold backdrop-blur-sm">
      {['auto', 'pc', 'mobile'].map(value => (
        <button key={value} type="button" onClick={() => choose(value)} aria-pressed={selected === value}
          className="px-2.5 py-1.5 rounded-lg text-white hover:bg-white/15 aria-pressed:bg-white aria-pressed:text-violet-700">
          {value === 'auto' ? `Auto · ${mode === 'pc' ? 'PC' : 'Celular'}` : value === 'pc' ? 'PC' : 'Celular'}
        </button>
      ))}
    </div>
  )
}

async function countDecks(userId: string): Promise<number | null> {
  const { count, error } = await supabase.from('decks').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  if (error) throw error
  return count
}

function useDeckCount(userId: string) {
  const [count, setCount] = useState<number | null | undefined>(undefined) // undefined = carregando · null = não deu para contar
  useEffect(() => {
    let cancelled = false
    countDecks(userId).then(n => { if (!cancelled) setCount(n) }).catch(() => { if (!cancelled) setCount(null) })
    return () => { cancelled = true }
  }, [userId])
  useAutoRefresh(async ({ isStale }) => {
    const n = await countDecks(userId)
    if (!isStale()) setCount(n)
  }, { key: userId })
  return count
}

// Boas-vindas: foto, nome, valor estimado da coleção e troca PC/celular
function Hero({ mode, value }: { mode: Mode; value: CollectionValueState }) {
  const { profile } = useAuth()
  const name = profile?.display_name?.split(' ')[0] || 'treinador(a)'
  const initial = profile?.display_name?.charAt(0)?.toUpperCase() ?? '?'
  return (
    <header className="relative overflow-hidden rounded-3xl p-5 sm:p-7 text-white shadow-lg bg-gradient-to-br from-violet-700 via-fuchsia-700 to-orange-600 dark:from-violet-800 dark:via-fuchsia-800 dark:to-orange-800">
      {/* Pokébolas decorativas */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 w-48 h-48 rounded-full border-[18px] border-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute right-24 -bottom-16 w-36 h-36 rounded-full border-[14px] border-white/10" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-full overflow-hidden ring-4 ring-white/30 bg-white/20 grid place-items-center text-xl font-bold">
            {profile?.avatarSignedUrl ? <img src={profile.avatarSignedUrl} alt="" className="w-full h-full object-cover" /> : initial}
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">Olá, {name}!</h1>
            <p className="text-sm text-white">Sua coleção em um olhar</p>
          </div>
        </div>
        <ModePicker mode={mode} />
      </div>
      <div className="relative mt-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-white">Valor estimado da coleção</p>
          {value.status === 'ok'
            ? <p className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums"><Animated value={value.total} format={formatBRL} /></p>
            : value.status === 'error' ? <p className="text-lg font-semibold">Indisponível agora</p>
            : <span role="status" aria-label="Calculando o valor da coleção"><Skeleton className="mt-1 h-9 w-48" tone="bg-white/25" /></span>}
        </div>
        <Link to="/perfil" className="inline-flex items-center gap-1.5 text-sm font-semibold rounded-xl bg-black/20 px-3 py-2 hover:bg-black/30 backdrop-blur-sm">
          {value.status === 'ok' && value.semPreco > 0 ? `${number(value.semPreco)} sem preço · ver detalhes` : 'Ver estatísticas e medalhas'}
          <Icon name="arrow" size={16} />
        </Link>
      </div>
    </header>
  )
}

// Pokédex: anel com a porcentagem e barras por região
function DexCard({ dex, mode }: { dex: PokedexProgress | null | undefined; mode: Mode }) {
  return (
    <section aria-labelledby="home-pokedex" className="rounded-3xl p-5 sm:p-6 bg-white/85 shadow-sm ring-1 ring-black/5 dark:bg-slate-900/80 dark:ring-white/10">
      <div className="flex items-center justify-between gap-2">
        <h2 id="home-pokedex" className="flex items-center gap-2 text-lg font-bold"><Icon name="dex" />Pokédex</h2>
        <Link to={`/${mode}`} aria-label="Abrir a Pokédex" className="shrink-0 whitespace-nowrap text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">Abrir</Link>
      </div>
      {!dex ? (
        <div role="status" aria-label="Carregando a Pokédex" className="mt-4 flex items-center gap-5"><Skeleton className="w-36 h-36 rounded-full" /><div className="flex-1 space-y-3"><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div></div>
      ) : (
        <div className="mt-4 flex flex-col sm:flex-row items-center gap-5 sm:gap-6">
          <ProgressRing pct={dex.pct} size={150} label={`${percent(dex.pct)}% da Pokédex: ${dex.owned} de ${dex.total} Pokémon`}>
            <span className="text-3xl font-extrabold tracking-tight tabular-nums">{percent(dex.pct)}%</span>
            <span className="text-xs text-gray-600 dark:text-gray-300">{dex.owned} de {number(dex.total)}</span>
          </ProgressRing>
          <div className="w-full min-w-0">
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">Faltam <strong className="text-gray-900 dark:text-gray-100">{number(dex.total - dex.owned)}</strong> Pokémon para completar.</p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
              {dex.regions.map(r => (
                <li key={r.region} className="min-w-0">
                  <div className="flex justify-between text-[11px] text-gray-600 dark:text-gray-300">
                    <span className="truncate">{r.region}</span><span className="tabular-nums">{percent(r.pct)}%</span>
                  </div>
                  <div className="mt-0.5 h-1.5 rounded-full bg-violet-100 overflow-hidden dark:bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: `${r.pct}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  )
}

function StatCard({ icon, label, value, hint, to, tone }: { icon: string; label: string; value: ReactNode; hint?: ReactNode; to: string; tone: string }) {
  const t = TONES[tone]
  return (
    <Link to={to} className="group relative overflow-hidden rounded-2xl p-4 bg-white/85 shadow-sm ring-1 ring-black/5 hover:shadow-lg motion-safe:transition motion-safe:hover:-translate-y-0.5 dark:bg-slate-900/80 dark:ring-white/10">
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${t.bar}`} />
      <div className="flex items-center justify-between">
        <span className={`grid place-items-center w-10 h-10 rounded-xl ${t.chip}`}><Icon name={icon} /></span>
        <span className="text-gray-400 group-hover:text-gray-600 dark:text-gray-500 dark:group-hover:text-gray-300"><Icon name="arrow" size={16} /></span>
      </div>
      <div className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums">
        {typeof value === 'number' ? <Animated value={value} /> : value === null ? '—' : <Skeleton className="h-8 w-20" />}
      </div>
      <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">{label}</h2>
      {hint && <p className="text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
    </Link>
  )
}

function Shortcut({ icon, title, subtitle, to, onClick, highlight }: { icon: string; title: string; subtitle: string; to?: string; onClick?: () => void; highlight?: boolean }) {
  const base = 'flex items-center gap-3 rounded-2xl p-3.5 text-left shadow-sm motion-safe:transition motion-safe:hover:-translate-y-0.5 hover:shadow-md'
  const style = highlight
    ? 'text-white bg-gradient-to-br from-violet-600 to-fuchsia-600 dark:from-violet-500 dark:to-fuchsia-600'
    : 'bg-white/85 ring-1 ring-black/5 dark:bg-slate-900/80 dark:ring-white/10'
  const content = (
    <>
      <span className={`grid place-items-center w-10 h-10 shrink-0 rounded-xl ${highlight ? 'bg-white/20' : 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'}`}><Icon name={icon} /></span>
      <span className="min-w-0">
        <span className="block text-sm font-bold">{title}</span>
        <span className={`block text-xs truncate ${highlight ? 'text-white' : 'text-gray-500 dark:text-gray-400'}`}>{subtitle}</span>
      </span>
    </>
  )
  return to
    ? <Link to={to} className={`${base} ${style}`}>{content}</Link>
    : <button type="button" onClick={onClick} className={`${base} ${style}`}>{content}</button>
}

// Últimas cartas: em leque no PC (endireitam ao passar o mouse), em carrossel no celular
function RecentCards({ cards, isPC }: { cards: CollectionEntry[]; isPC: boolean }) {
  const [zoom, setZoom] = useState<CollectionEntry | null>(null)
  // Leque centralizado: a carta do meio fica reta e as das pontas, inclinadas
  const tilt = (i: number) => (i - (cards.length - 1) / 2) * 3.5
  return (
    <>
      <ul className={isPC
        ? 'flex justify-center items-end gap-2 lg:gap-4 pt-4 pb-2'
        : 'flex gap-3 overflow-x-auto snap-x snap-mandatory -mx-5 px-5 sm:-mx-6 sm:px-6 py-2 [scrollbar-width:thin]'}>
        {cards.map((card, i) => (
          <li key={card.key} className={isPC ? 'w-[15%] max-w-40 min-w-0' : 'snap-start shrink-0 w-[42%] max-w-44'}>
            <button type="button" disabled={!card.image_url} onClick={() => setZoom(card)} aria-label={`Ampliar ${card.label}`}
              style={isPC ? { '--giro': `${tilt(i)}deg` } as CSSProperties : undefined}
              className={`relative block w-full aspect-[63/88] rounded-xl overflow-hidden bg-black/5 shadow-md ring-1 ring-black/5 enabled:cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:bg-white/5 dark:ring-white/10
                ${isPC ? '[transform:rotate(var(--giro))] hover:[transform:translateY(-12px)_rotate(0deg)_scale(1.06)] focus-visible:[transform:translateY(-12px)_rotate(0deg)_scale(1.06)] motion-safe:transition-transform motion-safe:duration-300 hover:z-10 focus-visible:z-10 hover:shadow-xl' : ''}`}>
              {card.image_url
                ? <img src={cardThumb(card.image_url, 180)} alt="" loading="lazy" className="w-full h-full object-contain" />
                : <span className="grid place-items-center w-full h-full text-gray-400"><Icon name="cards" size={28} /></span>}
              <span className="absolute top-1.5 left-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                <time dateTime={card.created_at ?? undefined}>{whenAdded(card.created_at ?? '')}</time>
              </span>
            </button>
            <p className="mt-2 text-sm font-bold truncate" title={card.label}>{card.label}</p>
            <p className="text-xs text-gray-500 truncate dark:text-gray-400" title={card.where}>{card.where}</p>
          </li>
        ))}
      </ul>
      {zoom?.image_url && <CardZoomViewer src={zoom.image_url} alt={zoom.label} onClose={() => setZoom(null)} />}
    </>
  )
}

export default function HomePage() {
  const session = useSession()
  return <Dashboard key={session.user.id} userId={session.user.id} />
}

function Dashboard({ userId }: { userId: string }) {
  const mode = useMode()
  const isPC = mode === 'pc'
  const navigate = useNavigate()
  const collection = useCollection(userId)
  const value = useCollectionValue(collection)
  const decks = useDeckCount(userId)
  const [scanning, setScanning] = useState(false)
  const [warning, setWarning] = useState('')
  const summary = useMemo(() => {
    if (collection.status !== 'ok') return null
    const { items } = collection
    return {
      total: items.reduce((sum, card) => sum + card.quantity, 0),
      excess: items.filter(c => c.isExcess).reduce((sum, card) => sum + card.quantity, 0),
      dex: pokedexProgress(items),
      recent: items.filter(c => Number.isFinite(Date.parse(c.created_at ?? '')))
        .sort((a, b) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? '')).slice(0, RECENT_MAX),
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

  function scanned(prefill: CardDetails) {
    setScanning(false)
    if (prefill?.pokemonId) navigate(`/pokemon/${prefill.pokemonId}`, { state: { prefill } })
    else setWarning('Não foi possível identificar o Pokémon. Tente escanear novamente.')
  }

  const binders = `/ficharios?mode=${mode}`
  const plural = (n: number | null | undefined, one: string, many: string) => (typeof n === 'number' ? `${number(n)} ${n === 1 ? one : many}` : n === null ? '—' : '…')
  const empty = summary && summary.total === 0

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6 text-gray-900 dark:text-gray-100">
      <Hero mode={mode} value={value} />

      {collection.status === 'error' && (
        <p role="alert" className="rounded-2xl p-4 bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30">
          Não foi possível carregar sua coleção. <button type="button" className="underline font-semibold" onClick={() => window.location.reload()}>Tentar novamente</button>
        </p>
      )}

      <div className={`grid gap-4 sm:gap-5 ${isPC ? 'lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]' : ''}`}>
        <DexCard dex={summary?.dex} mode={mode} />
        <section aria-label="Resumo" className="grid grid-cols-2 gap-3 sm:gap-4 content-start">
          <StatCard icon="cards" label="Total de cartas" value={summary?.total} hint="Pokédex, fichários e Excesso" to="/perfil" tone="sky" />
          <StatCard icon="binders" label="Fichários" value={collection.status === 'ok' ? collection.binderCount : undefined} hint="Fichários pessoais" to={binders} tone="teal" />
          <StatCard icon="decks" label="Decks" value={decks} hint="Montados no app" to="/decks" tone="rose" />
          <StatCard icon="extra" label="No Excesso" value={summary?.excess} hint="Cartas repetidas" to={`/excesso?mode=${mode}`} tone="amber" />
        </section>
      </div>

      <nav aria-label="Atalhos" className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <Shortcut icon="binders" title="Fichários" subtitle={plural(collection.status === 'ok' ? collection.binderCount : undefined, 'fichário', 'fichários')} to={binders} />
        <Shortcut icon="decks" title="Decks" subtitle={plural(decks, 'deck', 'decks')} to="/decks" />
        <Shortcut icon="extra" title="Excesso" subtitle={plural(summary?.excess, 'carta', 'cartas')} to={`/excesso?mode=${mode}`} />
        <Shortcut icon="camera" title="Câmera" subtitle="Cadastrar pela foto" onClick={openScanner} highlight />
      </nav>
      {warning && <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">{warning}</p>}

      <section aria-labelledby="home-recentes" className="rounded-3xl p-5 sm:p-6 bg-white/85 shadow-sm ring-1 ring-black/5 dark:bg-slate-900/80 dark:ring-white/10">
        <div className="flex items-center justify-between gap-2">
          <h2 id="home-recentes" className="text-lg font-bold">Últimas cartas adicionadas</h2>
          <Link to={`/${mode}`} className="shrink-0 whitespace-nowrap text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">Ver Pokédex</Link>
        </div>
        {!summary && collection.status !== 'error' && (
          <div role="status" aria-label="Carregando as últimas cartas" className="mt-4 grid grid-cols-3 sm:grid-cols-6 gap-3">
            {Array.from({ length: RECENT_MAX }, (_, i) => <Skeleton key={i} className="aspect-[63/88]" />)}
          </div>
        )}
        {empty && (
          <div className="mt-4 rounded-2xl border-2 border-dashed border-violet-200 p-6 text-center dark:border-violet-500/30">
            <p className="font-semibold">Sua coleção ainda está vazia.</p>
            <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">Cadastre a primeira carta pela câmera ou pela busca no menu.</p>
            <button type="button" onClick={openScanner} className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white bg-gradient-to-br from-violet-600 to-fuchsia-600"><Icon name="camera" />Usar a câmera</button>
          </div>
        )}
        {summary && !empty && (summary.recent.length
          ? <RecentCards cards={summary.recent} isPC={isPC} />
          : <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">As cartas novas aparecem aqui com a data em que foram adicionadas.</p>)}
      </section>
      {scanning && <CameraScanner onCardScanned={scanned} onClose={() => setScanning(false)} batchDestination={POKEDEX_DESTINATION} />}
    </div>
  )
}
