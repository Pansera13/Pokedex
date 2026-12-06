import { useCallback, useState } from 'react'

const KEY = 'pokedex-theme'

function current() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState(current)

  const toggle = useCallback(() => {
    const next = current() === 'dark' ? 'light' : 'dark'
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
