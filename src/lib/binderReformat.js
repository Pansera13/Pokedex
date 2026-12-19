// "Duplicar com outro formato" (sem acesso ao banco; testado em tests/binderReformat.test.js).
// Cada espaço fica na mesma folha, linha e coluna. Carta cuja posição não existe no formato novo vai para o
// próximo espaço livre (a partir da linha seguinte; senão nas folhas seguintes; sem espaço, cria folha).
// Mescla que não cabe é desfeita e a carta dela não vai para a cópia (volta em `removed` para avisar).
// → { pages: [slots], removed: [{ page, row, col, name }], moved }  (page/row/col contados a partir de 1)

const emptySlot = () => ({ occupied: false, colspan: 1, rowspan: 1, image_url: null, collection: null, language: null, rarity: null, notes: null })
// Espaço reservado (modelo) também acompanha a posição, como uma carta
const hasCard = s => !!s && (s.occupied || !!s.image_url || !!s.reserved)
const nameOf = s => s.notes || s.collection || s.reserved?.name || 'Carta'

export function reformatPages({ pages, oldCols, cols, rows }) {
  const size = cols * rows
  const source = [...pages].sort((a, b) => a.position - b.position)
  const target = Array.from({ length: Math.max(1, source.length) }, () => Array.from({ length: size }, emptySlot))
  const taken = target.map(() => new Array(size).fill(false)) // espaço com carta ou coberto por mescla
  const removed = []
  const overflow = [] // { slot, page, start }

  // 1ª passada: tudo que cabe na mesma posição (posições de origem não se sobrepõem, então não há choque)
  source.forEach((pg, p) => {
    ;(pg.slots ?? []).forEach((slot, idx) => {
      if (!slot) return // coberto por mescla: a mescla é tratada pelo espaço principal
      const row = Math.floor(idx / oldCols)
      const col = idx % oldCols
      const colspan = slot.colspan || 1
      const rowspan = slot.rowspan || 1
      if (colspan > 1 || rowspan > 1) {
        if (row + rowspan <= rows && col + colspan <= cols) {
          for (let r = row; r < row + rowspan; r++) {
            for (let c = col; c < col + colspan; c++) { target[p][r * cols + c] = null; taken[p][r * cols + c] = true }
          }
          target[p][row * cols + col] = { ...slot, colspan, rowspan }
        } else if (hasCard(slot)) {
          removed.push({ page: p + 1, row: row + 1, col: col + 1, name: nameOf(slot) })
        }
        return
      }
      if (!hasCard(slot)) return
      if (row < rows && col < cols) {
        target[p][row * cols + col] = { ...slot, colspan: 1, rowspan: 1 }
        taken[p][row * cols + col] = true
      } else {
        // Coluna que sumiu: continua na linha seguinte; linha que sumiu: na folha seguinte
        overflow.push({ slot, page: p, start: row < rows ? (row + 1) * cols : size })
      }
    })
  })

  // 2ª passada: as que não couberam, na ordem, sempre para a frente
  for (const { slot, page, start } of overflow) {
    let p = page
    let i = start
    for (;;) {
      if (p === target.length) { target.push(Array.from({ length: size }, emptySlot)); taken.push(new Array(size).fill(false)) }
      if (i >= size) { p++; i = 0; continue }
      if (!taken[p][i]) break
      i++
    }
    target[p][i] = { ...slot, colspan: 1, rowspan: 1 }
    taken[p][i] = true
  }

  return { pages: target, removed, moved: overflow.length }
}
