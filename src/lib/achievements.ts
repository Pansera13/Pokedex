// Medalhas: calculadas na hora a partir das estatísticas (nada é gravado no banco).
import type { PokedexProgress } from './stats.ts'

export type Medal = { id: string; group: string; icon: string; title: string; description: string; current: number; goal: number; done: boolean }
export type SetProgress = { id: string; name: string; owned: number; total: number; done?: boolean }
type MedalProps = Omit<Medal, 'current' | 'goal' | 'done'>

const POKEDEX_STEPS = [10, 25, 50, 75, 100]
const MONTH_STEPS = [10, 50, 100]
const REGION_ICONS: Record<string, string> = { Kanto: '🔴', Johto: '🟡', Hoenn: '🟢', Sinnoh: '🔵', Unova: '⚫', Kalos: '🟣', Alola: '🌺', Galar: '🛡️', Paldea: '🍇' }

const medal = (props: MedalProps, current: number, goal: number): Medal => ({ ...props, current: Math.min(current, goal), goal, done: current >= goal })

// pokedex: pokedexProgress(); bestMonth: cardsPerMonth().best; sets: setProgress()
export function buildAchievements({ pokedex, bestMonth, sets }: { pokedex: PokedexProgress; bestMonth: number; sets: SetProgress[] }): Medal[] {
  const pokedexMedals = POKEDEX_STEPS.map(step => medal({
    id: `pokedex-${step}`, group: 'Pokédex', icon: step === 100 ? '👑' : '📖',
    title: step === 100 ? 'Pokédex completa' : `${step}% da Pokédex`,
    description: `Ter carta de ${Math.ceil((pokedex.total * step) / 100)} Pokémon diferentes na coleção`,
  }, pokedex.owned, Math.ceil((pokedex.total * step) / 100)))

  const regionMedals = pokedex.regions.map(r => medal({
    id: `region-${r.region}`, group: 'Regiões', icon: REGION_ICONS[r.region] ?? '🗺️',
    title: `${r.region} completo`, description: `Todos os ${r.total} Pokémon de ${r.region}`,
  }, r.owned, r.total))

  const setMedals = sets.map(s => medal({
    id: `set-${s.id}`, group: 'Coleções', icon: '🗂️',
    title: s.done ? `${s.name} completa` : `Completar ${s.name}`, description: `As ${s.total} cartas oficiais da coleção`,
  }, s.owned, s.total))

  const monthMedals = MONTH_STEPS.map(step => medal({
    id: `month-${step}`, group: 'Cartas por mês', icon: step >= 100 ? '🔥' : '📅',
    title: `${step} cartas num mês`, description: `Cadastrar ${step} cartas na Pokédex no mesmo mês`,
  }, bestMonth, step))

  return [...pokedexMedals, ...regionMedals, ...setMedals, ...monthMedals]
}
