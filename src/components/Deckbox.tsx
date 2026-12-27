import { pickCover, deckStats, DECK_SIZE } from '../lib/decks'
import { cardThumb } from '../lib/images'
import type { CSSProperties, ReactNode } from 'react'

// Carta do deck com o que a caixa precisa (capa, maço e total)
export type DeckboxCard = {
  id?: string; name: string; image_url?: string | null; category?: string | null; energy_type?: string | null
  rarity?: string | null; hp?: number | null; quantity: number
}

const STACK = 5 // cartas que aparecem saindo da caixa

// Medidas da caixa em px (largura, altura, profundidade) e da aba da tampa
const W = 128
const H = 150
const D = 96
const ABA = 62 // altura da aba da tampa que desce pela frente e pelas laterais
const FOLGA = 3 // a tampa é um pouco maior que o corpo, para encaixar por fora
const CARTA_W = 104
const CARTA_H = Math.round(CARTA_W * 88 / 63)

// Face posicionada pelo centro da caixa
function Face({ w, h, transform, className = '', style, children }: {
  w: number; h: number; transform: string; className?: string; style?: CSSProperties; children?: ReactNode
}) {
  return (
    <div
      className={`absolute rounded-[6px] [backface-visibility:visible] ${className}`}
      style={{ width: w, height: h, left: -w / 2, top: -h / 2, transform, ...style }}
    >
      {children}
    </div>
  )
}

// Com foto de capa: frente com a imagem; aba da tampa continua a mesma imagem (mesma escala, alinhada pelo topo)
const photoFront = (url: string): CSSProperties => ({ backgroundImage: `url("${url}")`, backgroundSize: `${W}px ${H}px`, backgroundPosition: 'center' })
const photoFlap = (url: string): CSSProperties => ({ backgroundImage: `url("${url}")`, backgroundSize: `${W}px ${H}px`, backgroundPosition: `${FOLGA}px 0`, backgroundRepeat: 'no-repeat', backgroundColor: '#111' })
// Laterais, fundo e topo: a mesma foto desfocada e escurecida, imitando a estampa da frente
function PhotoSide({ url, shade = 0.55 }: { url: string; shade?: number }) {
  return (
    <span className="absolute inset-0 overflow-hidden rounded-[6px]" aria-hidden="true">
      <span className="absolute -inset-4 bg-cover bg-center" style={{ backgroundImage: `url("${url}")`, filter: `blur(10px) brightness(${shade}) saturate(1.25)` }} />
    </span>
  )
}

// Deckbox: caixa 3D de couro vista de 3/4, com a pokébola na aba da tampa.
// Ao passar o mouse (ou focar com o teclado) a tampa abre pela dobradiça de trás, como uma deckbox real,
// e as cartas sobem uma atrás da outra. Ao fechar, as cartas descem primeiro e a tampa espera, para não atravessá-las.
export default function Deckbox({ deck, cards, onOpen }: {
  deck: { cover_card_id: string | null; cover_image_url?: string | null; name: string; id?: string; is_public?: boolean }
  cards: DeckboxCard[]; onOpen?: () => void
}) {
  const cover = pickCover(cards, deck.cover_card_id)
  const { total } = deckStats(cards)
  // Cartas do maço: a capa na frente, depois as demais com imagem
  const stack = [cover, ...cards.filter(c => c !== cover && c.image_url)].filter((c): c is DeckboxCard => !!c?.image_url).slice(0, STACK)
  const photo = deck.cover_image_url || null

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Abrir deck ${deck.name}, ${total} cartas`}
      className="group relative w-52 shrink-0 flex flex-col items-center focus:outline-none"
    >
      <div className="relative w-full h-[320px] [perspective:900px]" aria-hidden="true">
        {/* Brilho vermelho no chão */}
        <div className="absolute left-1/2 bottom-3 w-44 h-10 -translate-x-1/2 rounded-[50%] bg-red-600/40 blur-xl transition-opacity duration-500 group-hover:opacity-80" />

        {/* Caixa: ponto de origem no centro do corpo */}
        <div
          className="absolute left-1/2 top-[66%] [transform-style:preserve-3d] transition-transform duration-500 ease-out [transform:rotateX(-16deg)_rotateY(-30deg)] group-hover:[transform:rotateX(-20deg)_rotateY(-24deg)] group-focus-visible:[transform:rotateX(-20deg)_rotateY(-24deg)]"
        >
          {/* Maço dentro da caixa: a carta de trás sobe mais */}
          {stack.map((c, depth) => (
            <img
              key={c.id}
              src={cardThumb(c.image_url, 140)}
              alt=""
              draggable={false}
              className="absolute max-w-none rounded-md shadow-md object-cover transition-transform duration-500 ease-out delay-0 group-hover:[transition-delay:var(--atraso)] group-focus-visible:[transition-delay:var(--atraso)] [transform:var(--fechado)] group-hover:[transform:var(--aberto)] group-focus-visible:[transform:var(--aberto)]"
              style={{
                width: CARTA_W,
                height: CARTA_H,
                left: -CARTA_W / 2,
                top: -CARTA_H / 2,
                '--fechado': `translate3d(0, ${H / 2 - CARTA_H / 2 - 4}px, ${D / 2 - 14 - depth * 11}px)`,
                '--aberto': `translate3d(0, ${H / 2 - CARTA_H / 2 - 4 - (64 + depth * 12)}px, ${D / 2 - 14 - depth * 11}px)`,
                '--atraso': `${150 + depth * 45}ms`,
              } as CSSProperties}
            />
          ))}

          {/* Corpo */}
          <Face w={W} h={H} transform={`translateZ(${D / 2}px)`} className="couro-deckbox" style={photo ? photoFront(photo) : undefined} />
          <Face w={W} h={H} transform={`rotateY(180deg) translateZ(${D / 2}px)`} className={`couro-deckbox ${photo ? '' : 'brightness-50'}`}>{photo && <PhotoSide url={photo} shade={0.35} />}</Face>
          <Face w={D} h={H} transform={`rotateY(90deg) translateZ(${W / 2}px)`} className={`couro-deckbox ${photo ? '' : 'brightness-[0.6]'}`}>{photo && <PhotoSide url={photo} shade={0.5} />}</Face>
          <Face w={D} h={H} transform={`rotateY(-90deg) translateZ(${W / 2}px)`} className={`couro-deckbox ${photo ? '' : 'brightness-50'}`}>{photo && <PhotoSide url={photo} shade={0.4} />}</Face>
          <Face w={W} h={D} transform={`rotateX(-90deg) translateZ(${H / 2}px)`} className={`couro-deckbox ${photo ? '' : 'brightness-50'}`}>{photo && <PhotoSide url={photo} shade={0.3} />}</Face>

          {/* Tampa: dobradiça na borda de cima, atrás. Abre girando para trás. */}
          <div
            className="absolute [transform-style:preserve-3d]"
            style={{ transform: `translate3d(0, ${-H / 2}px, ${-D / 2}px)` }}
          >
            <div className="[transform-style:preserve-3d] origin-[0_0] transition-transform duration-500 ease-out delay-[380ms] group-hover:delay-0 group-focus-visible:delay-0 group-hover:[transform:rotateX(112deg)] group-focus-visible:[transform:rotateX(112deg)]">
              {/* Topo */}
              <Face w={W + FOLGA * 2} h={D + FOLGA}
                transform={`translate3d(0, -1px, ${(D + FOLGA) / 2}px) rotateX(90deg)`}
                className={`couro-deckbox ${photo ? '' : 'brightness-110'}`}>{photo && <PhotoSide url={photo} shade={0.6} />}</Face>
              {/* Aba da frente com a pokébola */}
              <Face w={W + FOLGA * 2} h={ABA}
                transform={`translate3d(0, ${ABA / 2 - 1}px, ${D + FOLGA}px)`}
                className="couro-deckbox" style={photo ? photoFlap(photo) : undefined}>
                {!photo && <div className="pokebola-deckbox absolute left-1/2 bottom-2 w-12 h-12 -translate-x-1/2" />}
              </Face>
              {/* Abas laterais */}
              <Face w={D + FOLGA} h={ABA}
                transform={`translate3d(${W / 2 + FOLGA}px, ${ABA / 2 - 1}px, ${(D + FOLGA) / 2}px) rotateY(90deg)`}
                className={`couro-deckbox ${photo ? '' : 'brightness-[0.6]'}`}>{photo && <PhotoSide url={photo} shade={0.5} />}</Face>
              <Face w={D + FOLGA} h={ABA}
                transform={`translate3d(${-(W / 2 + FOLGA)}px, ${ABA / 2 - 1}px, ${(D + FOLGA) / 2}px) rotateY(-90deg)`}
                className={`couro-deckbox ${photo ? '' : 'brightness-50'}`}>{photo && <PhotoSide url={photo} shade={0.4} />}</Face>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-1 text-center px-2">
        <p className="font-bold leading-tight line-clamp-2 text-gray-900 dark:text-gray-100">{deck.name}</p>
        <p className={`text-xs font-semibold mt-0.5 ${total === DECK_SIZE ? 'text-emerald-600 dark:text-emerald-300' : 'text-gray-500 dark:text-white/70'}`}>
          {total}/{DECK_SIZE} cartas {deck.is_public ? '· 🌐' : '· 🔒'}
        </p>
      </div>
    </button>
  )
}
