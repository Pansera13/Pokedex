import { useCallback, useState } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'pokedex-theme'

function current(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(current)

  const toggle = useCallback(() => {
    const next: Theme = current() === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.toggle('dark', next === 'dark')
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // sem localStorage o tema só vale até recarregar a página
    }
    setTheme(next)
  }, [])

  return [theme, toggle]
}
