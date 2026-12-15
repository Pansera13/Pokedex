import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import CardSearch from './CardSearch'
import UserAvatar from './UserAvatar'
import ThemeToggle from './ThemeToggle'
import { useCardSearchTarget } from '../contexts/CardSearchTarget'
import { useAuth } from '../contexts/AuthContext'
import { tradeActionCount, TRADES_CHANGED } from '../lib/trades'
import { useAutoRefresh } from '../hooks/useAutoRefresh'

// Quantas trocas pedem uma ação minha (proposta nova recebida ou troca aceita esperando minha confirmação)
function useTradeCount(pathname) {
  const { session } = useAuth()
  const userId = session?.user?.id
  const [count, setCount] = useState(0)
  const seq = useRef(0)
  // Só a resposta mais recente vale; erro (null) mantém o número anterior
  const refresh = useCallback(async (isStale = () => false) => {
    if (!userId) return
    const n = ++seq.current
    const c = await tradeActionCount(userId)
    if (n === seq.current && c != null && !isStale()) setCount(c)
  }, [userId])

  useEffect(() => { if (!userId) setCount(0) }, [userId])
  // Ao trocar de página ou de usuário: atualiza na hora
  useEffect(() => { refresh() }, [refresh, pathname])
  // Ação nas Trocas (aceitar, confirmar…): atualiza na hora
  useEffect(() => {
    const onChange = () => refresh()
    window.addEventListener(TRADES_CHANGED, onChange)
    return () => window.removeEventListener(TRADES_CHANGED, onChange)
  }, [refresh])
  // A cada 15 s, com a mesma regra das telas (aba escondida não consulta)
  useAutoRefresh(({ isStale }) => refresh(isStale), { enabled: !!userId, key: userId ?? '' })
  return count
}

const MODE_KEY = 'pokedex-modo'

// Modo PC/celular da navegação: o da tela atual ou, se ela não diz, o último usado
function readStoredMode() {
  try { return sessionStorage.getItem(MODE_KEY) } catch { return null } // indisponível: usa o padrão
}

function useMode() {
  const { pathname, search } = useLocation()
  const fromUrl = pathname === '/mobile' ? 'mobile'
    : pathname === '/pc' ? 'pc'
    : new URLSearchParams(search).get('mode')
  const urlMode = fromUrl === 'mobile' || fromUrl === 'pc' ? fromUrl : null

  // Lembra o último modo fora do render (efeito colateral)
  useEffect(() => {
    if (!urlMode) return
    try { sessionStorage.setItem(MODE_KEY, urlMode) } catch { /* ignora */ }
  }, [urlMode])

  return (urlMode ?? readStoredMode()) === 'mobile' ? 'mobile' : 'pc'
}

const linkClass = active => [
  'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold transition-colors shrink-0',
  active
    ? 'bg-violet-600 text-white dark:bg-violet-500'
    : 'text-gray-600 hover:bg-white/70 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white',
].join(' ')

export default function TopNav() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const mode = useMode()
  const searchTarget = useCardSearchTarget()
  const tradeCount = useTradeCount(pathname)

  const items = [
    { label: 'Pokédex', icon: '📖', to: mode === 'mobile' ? '/mobile' : '/pc', active: ['/pc', '/mobile', '/pokemon'].some(p => pathname.startsWith(p)) },
    { label: 'Fichários', icon: '📚', to: `/ficharios?mode=${mode}`, active: pathname.startsWith('/ficharios') },
    { label: 'Excesso', icon: '🔁', to: `/excesso?mode=${mode}`, active: pathname.startsWith('/excesso') },
    { label: 'Decks', icon: '🃏', to: '/decks', active: pathname.startsWith('/decks') },
    { label: 'Desejos', icon: '⭐', to: '/desejos', active: pathname.startsWith('/desejos') },
    { label: 'Sets', icon: '🧩', to: '/sets', active: pathname.startsWith('/sets') },
    { label: 'Trocas', icon: '🤝', to: '/trocas', active: pathname.startsWith('/trocas'), badge: tradeCount },
  ]

  async function handleSignOut() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <nav aria-label="Navegação principal" className="shrink-0 z-30 superficie-vidro shadow-sm backdrop-blur-md border-b border-white/60 dark:border-white/10">
      <div className="px-2 sm:px-4 py-2 flex flex-wrap items-center gap-1 sm:gap-2">
        <NavLink to="/" aria-label="Pokédex TCG — início" className="flex items-center gap-2 mr-1 md:mr-2 shrink-0 text-base font-bold text-gray-900 dark:text-gray-100">
          <img src="/logo.webp" alt="" width="32" height="32" className="w-8 h-8 rounded-full shadow-sm" />
          <span className="hidden md:inline">Pokédex TCG</span>
        </NavLink>
        {items.map(item => (
          <NavLink key={item.label} to={item.to} aria-label={item.badge ? `${item.label} (${item.badge} pendentes)` : item.label} aria-current={item.active ? 'page' : undefined} className={`relative ${linkClass(item.active)}`}>
            <span aria-hidden="true">{item.icon}</span>
            <span className="hidden sm:inline">{item.label}</span>
            {item.badge > 0 && (
              <span aria-hidden="true" className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-4 text-center">{item.badge > 9 ? '9+' : item.badge}</span>
            )}
          </NavLink>
        ))}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <CardSearch variant="header" target={searchTarget} />
          <UserAvatar />
          <ThemeToggle size="sm" />
          <button onClick={handleSignOut} aria-label="Sair" className="text-sm font-medium text-gray-500 hover:text-red-600 transition-colors px-1 dark:text-gray-400 dark:hover:text-red-400">
            <span className="hidden sm:inline">Sair</span>
            <span className="sm:hidden" aria-hidden="true">⎋</span>
          </button>
        </div>
      </div>
    </nav>
  )
}
