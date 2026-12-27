// Largura da versão "low" das imagens da TCGdex (em px reais)
const TCGDEX_LOW_WIDTH = 245

// Na grade as cartas são pequenas: para imagens da TCGdex usa a versão leve (~18 KB em vez de ~65 KB),
// a não ser que a carta apareça grande o bastante para precisar da alta. Outras URLs ficam intactas.
// Não exige migração: o banco continua guardando .../high.webp.
export function cardThumb<U extends string | null | undefined>(url: U, displayWidth?: number): U | string {
  if (!url || !url.includes('assets.tcgdex.net') || !url.endsWith('/high.webp')) return url
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const needed = (displayWidth || 0) * dpr
  return needed > TCGDEX_LOW_WIDTH ? url : url.replace(/\/high\.webp$/, '/low.webp')
}
