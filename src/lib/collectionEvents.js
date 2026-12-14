// Aviso "a coleção mudou": quem grava cartas da Pokédex, espaços de fichário ou decks dispara depois de salvar.
// As telas com useAutoRefresh releem na hora, nesta aba e nas outras abas do mesmo navegador
// (outro aparelho é coberto pela releitura de 15 s)
export const COLLECTION_CHANGED = 'collection:changed'
const CHANNEL = 'pokedex-collection'

let channel = null
function getChannel() {
  if (channel === null) {
    try { channel = typeof BroadcastChannel === 'undefined' ? false : new BroadcastChannel(CHANNEL) } catch { channel = false }
  }
  return channel || null
}

export function notifyCollectionChanged() {
  window.dispatchEvent(new Event(COLLECTION_CHANGED))
  try { getChannel()?.postMessage('changed') } catch { /* sem BroadcastChannel: só esta aba */ }
}

// Avisos vindos de outras abas. Devolve a função que cancela a inscrição
export function subscribeOtherTabs(callback) {
  const ch = getChannel()
  if (!ch) return () => {}
  ch.addEventListener('message', callback)
  return () => ch.removeEventListener('message', callback)
}

// Mantém o estado anterior quando os dados relidos são iguais (a tela não pisca nem re-renderiza à toa).
// Uso: setX(prev => keepIfSame(prev, next))
export function keepIfSame(prev, next) {
  try {
    return JSON.stringify(prev) === JSON.stringify(next) ? prev : next
  } catch {
    return next
  }
}
