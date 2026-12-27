import { useCallback, useState } from 'react'

// Preferências da galeria guardadas por usuário no navegador (ex.: tamanho das cartas)
type GridSize = { cols?: number; rows?: number }
export type UserSettings = { pc?: GridSize; mobile?: GridSize & { size?: number }; [key: string]: unknown }

function getKey(userId: string | null | undefined): string {
  return `pokedex-settings-${userId}`
}

function load(userId: string | null | undefined): UserSettings {
  try {
    return JSON.parse(localStorage.getItem(getKey(userId)) || '{}')
  } catch {
    return {}
  }
}

export function useUserSettings(userId: string | null | undefined): [UserSettings, (patch: UserSettings) => void] {
  const [settings, setSettings] = useState<UserSettings>(() => load(userId))

  const update = useCallback((patch: UserSettings) => {
    setSettings(prev => {
      const next = { ...prev, ...patch }
      if (userId) localStorage.setItem(getKey(userId), JSON.stringify(next))
      return next
    })
  }, [userId])

  return [settings, update]
}
