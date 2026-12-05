const LANGUAGE_LABELS = { JA: 'Japonês', PT_BR: 'PT-BR', KO: 'Coreano', EN: 'Inglês', OTHER: 'Outro' }
const RARITY_LABELS = {
  COMMON: 'Comum', UNCOMMON: 'Incomum', RARE: 'Rara',
  HOLO_RARE: 'Rara Holo', ULTRA_RARE: 'Ultra Rara', SECRET_RARE: 'Rara Secreta',
}

export default function CardList({ cards, onSetFeatured, onEdit, onDelete }) {
  if (cards.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-200 rounded-xl text-sm">
        Nenhuma carta registrada ainda.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {cards.map(card => (
        <div
          key={card.id}
          className={`bg-white rounded-xl border p-4 flex gap-4 shadow-sm ${
            card.is_featured ? 'border-yellow-400 ring-1 ring-yellow-200' : 'border-gray-100'
          }`}
        >
          <div className="w-24 shrink-0">
            {card.image_url ? (
              <img
                src={card.image_url}
                alt="Carta"
                className="w-full rounded-lg object-cover aspect-[63/88] bg-gray-100"
              />
            ) : (
              <div className="w-full aspect-[63/88] rounded-lg bg-gray-100 flex items-center justify-center text-gray-300 text-xs">
                Sem imagem
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            {card.is_featured && (
              <span className="inline-block bg-yellow-100 text-yellow-700 text-xs font-semibold px-2 py-0.5 rounded-full mb-2">
                ★ Destaque
              </span>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {card.collection && (
                <>
                  <dt className="text-gray-500">Coleção</dt>
                  <dd className="font-medium text-gray-800 truncate">{card.collection}</dd>
                </>
              )}
              {card.language && (
                <>
                  <dt className="text-gray-500">Idioma</dt>
                  <dd className="font-medium text-gray-800">{LANGUAGE_LABELS[card.language] ?? card.language}</dd>
                </>
              )}
              {card.rarity && (
                <>
                  <dt className="text-gray-500">Raridade</dt>
                  <dd className="font-medium text-gray-800">{RARITY_LABELS[card.rarity] ?? card.rarity}</dd>
                </>
              )}
              {card.notes && (
                <>
                  <dt className="text-gray-500">Notas</dt>
                  <dd className="text-gray-700 col-span-1 truncate">{card.notes}</dd>
                </>
              )}
            </dl>

            <div className="flex flex-wrap gap-2 mt-3">
              {!card.is_featured && (
                <button
                  onClick={() => onSetFeatured(card.id)}
                  className="text-xs px-2.5 py-1 border border-yellow-400 text-yellow-700 rounded-lg hover:bg-yellow-50 transition-colors"
                >
                  Definir destaque
                </button>
              )}
              <button
                onClick={() => onEdit(card)}
                className="text-xs px-2.5 py-1 border border-blue-200 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
              >
                Editar
              </button>
              <button
                onClick={() => onDelete(card)}
                className="text-xs px-2.5 py-1 border border-red-200 text-red-500 rounded-lg hover:bg-red-50 transition-colors"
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
