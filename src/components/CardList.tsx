import { formatBRL } from '../lib/prices'
import { GradeBadge, Result } from './PhysicalCard'
import type { Tables } from '../types/database.ts'

// Carta da Pokédex como a página do Pokémon lê (tabela cards)
export type PokedexCardRow = Partial<Tables<'cards'>> & { id: string }
const LANGUAGE_LABELS: Record<string, string> = { JA: 'Japonês', PT_BR: 'PT-BR', KO: 'Coreano', EN: 'Inglês', OTHER: 'Outro' }
const RARITY_LABELS: Record<string, string> = {
  COMMON: 'Comum', UNCOMMON: 'Incomum', RARE: 'Rara',
  HOLO_RARE: 'Rara Holo', ULTRA_RARE: 'Ultra Rara', SECRET_RARE: 'Rara Secreta',
}

// values (opcional): { [card.id]: valor em R$ ou null } — manual ou de mercado
export default function CardList({ cards, onSetFeatured, onEdit, onDelete, values = {} }: {
  cards: PokedexCardRow[]; onSetFeatured: (cardId: string) => void; onEdit: (card: PokedexCardRow) => void
  onDelete: (card: PokedexCardRow) => void; values?: Record<string, number | null>
}) {
  if (cards.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-200 rounded-xl text-sm dark:text-gray-500 dark:border-white/15">
        Nenhuma carta registrada ainda.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {cards.map(card => (
        <div
          key={card.id}
          className={`superficie-vidro rounded-xl border p-4 flex gap-4 shadow-sm backdrop-blur-md ${
            card.is_featured ? 'border-yellow-400 ring-1 ring-yellow-200 dark:ring-yellow-400/30' : 'border-gray-100 dark:border-white/10'
          }`}
        >
          <div className="relative w-20 sm:w-24 shrink-0">
            <GradeBadge card={card} />
            {card.image_url ? (
              <img
                src={card.image_url}
                alt="Carta"
                className="w-full rounded-lg object-cover aspect-[63/88] bg-gray-100 dark:bg-white/10"
              />
            ) : (
              <div className="w-full aspect-[63/88] rounded-lg bg-gray-100 flex items-center justify-center text-gray-300 text-xs dark:bg-white/10 dark:text-gray-600">
                Sem imagem
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            {card.is_featured && (
              <span className="inline-block bg-yellow-100 text-yellow-700 text-xs font-semibold px-2 py-0.5 rounded-full mb-2 dark:bg-yellow-400/15 dark:text-yellow-300">
                ★ Destaque
              </span>
            )}
            <dl className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray-800 dark:text-gray-200">
              {card.condition && <><dt>Estado</dt><dd>{card.condition}</dd></>}
              {card.purchase_price_brl != null && <><dt>Preço pago</dt><dd>{formatBRL(card.purchase_price_brl)}</dd></>}
              {card.purchase_date && <><dt>Compra</dt><dd>{card.purchase_date.split('-').reverse().join('/')}</dd></>}
              {card.id in values && (
                <>
                  <dt className="text-gray-500 dark:text-gray-400">Valor</dt>
                  <dd className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatBRL(values[card.id])}
                    {card.manual_value_brl == null && values[card.id] != null && <span className="font-normal text-gray-400"> · mercado</span>}
                  </dd>
                </>
              )}
              {card.collection && (
                <>
                  <dt className="text-gray-500 dark:text-gray-400">Coleção</dt>
                  <dd className="font-medium text-gray-800 truncate dark:text-gray-200">{card.collection}</dd>
                </>
              )}
              {card.language && (
                <>
                  <dt className="text-gray-500 dark:text-gray-400">Idioma</dt>
                  <dd className="font-medium text-gray-800 dark:text-gray-200">{LANGUAGE_LABELS[card.language] ?? card.language}</dd>
                </>
              )}
              {card.rarity && (
                <>
                  <dt className="text-gray-500 dark:text-gray-400">Raridade</dt>
                  <dd className="font-medium text-gray-800 dark:text-gray-200">{RARITY_LABELS[card.rarity] ?? card.rarity}</dd>
                </>
              )}
              {card.notes && (
                <>
                  <dt className="text-gray-500 dark:text-gray-400">Notas</dt>
                  <dd className="text-gray-700 col-span-1 truncate dark:text-gray-300">{card.notes}</dd>
                </>
              )}
            </dl>
            <Result current={values[card.id]} paid={card.purchase_price_brl} />

            <div className="flex flex-wrap gap-2 mt-3">
              {!card.is_featured && (
                <button
                  onClick={() => onSetFeatured(card.id)}
                  className="text-xs px-2.5 py-1 border border-yellow-400 text-yellow-700 rounded-lg hover:bg-yellow-50 transition-colors dark:text-yellow-300 dark:hover:bg-yellow-400/10"
                >
                  Definir destaque
                </button>
              )}
              <button
                onClick={() => onEdit(card)}
                className="text-xs px-2.5 py-1 border border-blue-200 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors dark:border-blue-400/40 dark:text-blue-400 dark:hover:bg-blue-500/10"
              >
                Editar
              </button>
              <button
                onClick={() => onDelete(card)}
                className="text-xs px-2.5 py-1 border border-red-200 text-red-500 rounded-lg hover:bg-red-50 transition-colors dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
