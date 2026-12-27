import { useEffect } from 'react'

const MAX_PARALLEL = 6

// Baixa imagens em segundo plano (na ordem recebida, até 6 por vez) para que já estejam no cache
// do navegador quando forem exibidas. Ao mudar a lista, o que estava pendente é cancelado.
export function usePreloadImages(urls: string[]): void {
  const key = urls.join('|')

  useEffect(() => {
    const queue = key ? key.split('|').filter(Boolean) : []
    const pending = new Set<HTMLImageElement>()
    let cancelled = false

    function next() {
      if (cancelled) return
      while (pending.size < MAX_PARALLEL && queue.length) {
        const img = new Image()
        img.decoding = 'async'
        img.onload = img.onerror = () => { pending.delete(img); next() }
        pending.add(img)
        img.src = queue.shift() as string
      }
    }
    next()

    return () => {
      cancelled = true
      for (const img of pending) { img.onload = img.onerror = null; img.src = '' }
      pending.clear()
    }
  }, [key])
}
