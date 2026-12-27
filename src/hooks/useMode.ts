import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

export type Mode = 'pc' | 'mobile'

const MODE_KEY = 'pokedex-modo'

// Modo PC/celular da navegação: o da tela atual ou, se ela não diz, o último usado
function readStoredMode(): string | null {
  try { return sessionStorage.getItem(MODE_KEY) } catch { return null } // indisponível: usa o padrão
}

export function useMode(): Mode {
  const { pathname, search } = useLocation()
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)')
    const update = () => setNarrow(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const fromUrl = pathname === '/mobile' ? 'mobile'
    : pathname === '/pc' ? 'pc'
    : new URLSearchParams(search).get('mode')
  const urlMode: Mode | null = fromUrl === 'mobile' || fromUrl === 'pc' ? fromUrl : null

  const automatic: Mode = narrow ? 'mobile' : 'pc'
  const mode = urlMode ?? (pathname === '/' ? automatic : readStoredMode() || automatic)

  // Lembra o último modo fora do render (efeito colateral)
  useEffect(() => {
    if (!urlMode && pathname !== '/') return
    try { sessionStorage.setItem(MODE_KEY, mode) } catch { /* ignora */ }
  }, [urlMode, mode, pathname])

  return mode === 'mobile' ? 'mobile' : 'pc'
}
