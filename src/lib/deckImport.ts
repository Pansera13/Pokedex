import { findSetByCode, getSetCardList, findCardsByName, getCardDetails } from './tcgdex.ts'
import type { CardDetails, CardInput, CardResult } from './tcgdex.ts'
import { sameNumber, expandEnergyName, namesMatch, groupPtcglLines } from './ptcgl.ts'
import type { PtcglGroup, PtcglLine } from './ptcgl.ts'

// Procura na TCGdex cada linha de uma lista do PTCGL (parsePtcglList) para a tela de revisão.
// status: 'found' (sigla + número, nome confere) · 'byName' (uma carta com esse nome; conferir) ·
//         'ambiguous' (várias versões ou o número é de outra carta; escolher) · 'missing' (nada encontrado ou falha)
// choice: carta escolhida no formato de getCardDetails (vai para createDeckWithCards), sempre em inglês, como no PTCGL
// options: versões para escolher (máx. OPTIONS_MAX) · retryable: a TCGdex não respondeu (dá para tentar de novo)

export type ImportOption = CardInput & { englishName?: string | null }
export type LineResolution = {
  status: 'found' | 'byName' | 'ambiguous' | 'missing'
  choice: CardDetails | null
  options: ImportOption[]
  optionIndex?: number
  message: string | null
  retryable: boolean
}
export type ResolvedGroup = PtcglGroup & LineResolution & { optionIndex: number }

const PARALLEL = 4
const OPTIONS_MAX = 12

// Executa worker(item) com no máximo `parallel` ao mesmo tempo; para de pegar itens novos se signal for abortado
export async function runQueue<T, R>(
  items: T[],
  worker: (item: T, index: number) => Promise<R>,
  { parallel = PARALLEL, signal }: { parallel?: number; signal?: AbortSignal } = {},
): Promise<R[]> {
  const queue = [...items]
  const results = new Array<R>(items.length)
  async function next() {
    while (queue.length && !signal?.aborted) {
      const index = items.length - queue.length
      const item = queue.shift() as T
      results[index] = await worker(item, index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(parallel, items.length) }, next))
  return results
}

// Busca por nome (em inglês) guardada durante a sessão; falha não fica guardada
const nameSearches = new Map<string, Promise<CardResult[]>>()
function searchName(name: string): Promise<CardResult[]> {
  const key = name.toLowerCase()
  let search = nameSearches.get(key)
  if (!search) {
    search = findCardsByName(name, { strict: true, englishOnly: true }).catch(err => { nameSearches.delete(key); throw err })
    nameSearches.set(key, search)
  }
  return search
}

async function byName(line: PtcglLine): Promise<CardResult[]> {
  const name = expandEnergyName(line.name)
  const results = await searchName(name)
  return results.filter(c => namesMatch(c.englishName ?? c.name, name)).slice(0, OPTIONS_MAX)
}

// Carta com a sigla e o número da linha (cartas do set em inglês) ou null
async function bySetAndNumber(line: PtcglLine): Promise<ImportOption | null> {
  if (!line.setCode || !line.number) return null
  const setId = await findSetByCode(line.setCode)
  if (!setId) return null
  const card = (await getSetCardList(setId)).find(c => sameNumber(c.localId, line.number))
  return card ? { ...card, lang: 'en', englishName: card.name } : null
}

export async function resolveLine(line: PtcglLine): Promise<LineResolution> {
  try {
    const exact = await bySetAndNumber(line)
    if (exact && namesMatch(exact.name, expandEnergyName(line.name))) {
      return { status: 'found', choice: await getCardDetails(exact), options: [], message: null, retryable: false }
    }
    const named: ImportOption[] = await byName(line)
    // O número existe mas é outra carta: oferece essa e as versões com o nome da lista, sem marcar como encontrada
    const options = exact ? [exact, ...named.filter(o => o.id !== exact.id)].slice(0, OPTIONS_MAX) : named
    if (!options.length) return { status: 'missing', choice: null, options: [], message: 'Não encontrada na TCGdex.', retryable: false }
    const preferred = exact ? (named[0] ?? exact) : options[0]
    const message = exact
      ? `O nº ${line.number} de ${line.setCode} é “${exact.name}”, não “${line.name}”. Confira a versão.`
      : line.setCode ? `A sigla ${line.setCode} ${line.number ?? ''} não foi encontrada; achada pelo nome.` : 'Achada pelo nome.'
    return {
      status: exact || options.length > 1 ? 'ambiguous' : 'byName',
      choice: await getCardDetails(preferred),
      options,
      optionIndex: Math.max(0, options.findIndex(o => o.id === preferred.id)),
      message,
      retryable: false,
    }
  } catch {
    return { status: 'missing', choice: null, options: [], message: 'A TCGdex não respondeu.', retryable: true }
  }
}

// lines: resultado de parsePtcglList · onProgress(feitos, total) · signal: cancela ao fechar a janela
export async function resolveDeckLines(
  lines: PtcglLine[],
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ResolvedGroup[]> {
  const items = groupPtcglLines(lines) as ResolvedGroup[]
  let done = 0
  await runQueue(items, async item => {
    Object.assign(item, { optionIndex: 0 }, await resolveLine(item.line))
    if (!signal?.aborted) onProgress?.(++done, items.length)
  }, { signal })
  return items
}

// Detalhes da versão escolhida na revisão (uma das options)
export function detailsFor(option: ImportOption): Promise<CardDetails> {
  return getCardDetails(option)
}
