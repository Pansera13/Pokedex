import { useCallback, useState } from 'react'

function getKey(userId) {
  return `pokedex-settings-${userId}`
}

function load(userId) {
  try {
    return JSON.parse(localStorage.getItem(getKey(userId)) || '{}')
  } catch {
    return {}
  }
}

export function useUserSettings(userId) {
  const [settings, setSettings] = useState(() => load(userId))

  const update = useCallback((patch) => {
    setSettings(prev => {
      const next = { ...prev, ...patch }
      if (userId) localStorage.setItem(getKey(userId), JSON.stringify(next))
      return next
    })
  }, [userId])

  return [settings, update]
}
