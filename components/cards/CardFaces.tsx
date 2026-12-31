import Image from 'next/image';
import { CARD_IMAGES } from '@/lib/cardImages';
import { backFeatures, cardTone, formatAnnualFee } from '@/lib/cards/catalog';
import { ISSUER_LABELS } from '@/lib/discover/offerCopy';
import type { CardId } from '@/lib/points/types';
import type { CatalogCard } from '@/lib/types/cards';

const FACE = 'relative block w-full aspect-[1.586/1] overflow-hidden rounded-(--card-radius,14px) shadow-[var(--card-shadow,0_6px_18px_rgba(0,0,0,0.18))]';
const BACK_LABEL = 'block text-xs text-white/90';

/** Card art from assets/cards, or a plain tinted card with its name when there is none. */
export function CardFront({ card, sizes, decorative = false, priority = false }: {
  card: Pick<CatalogCard, 'id' | 'issuer' | 'name' | 'image_key'>;
  sizes: string;
  /** The surrounding control already names the card */
  decorative?: boolean;
  priority?: boolean;
}) {
  const image = card.image_key ? CARD_IMAGES[card.image_key as CardId] : undefined;
  const label = `${ISSUER_LABELS[card.issuer]} ${card.name}`;
  if (!image) {
    return (
      <span
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : `${label} card`}
        aria-hidden={decorative || undefined}
        className={FACE}
        style={{ backgroundColor: cardTone(card) }}
      >
        {/* One row, so both show on the card's top edge; issuer first to a screen reader, as in its label */}
        <span className="flex flex-row-reverse items-baseline justify-between gap-3 px-[18px] py-[9px] text-left text-white">
          <span className="shrink-0 text-[13px] font-semibold">{ISSUER_LABELS[card.issuer]}</span>{' '}
          <span className="text-[17px] font-extrabold leading-tight tracking-tight">{card.name}</span>
        </span>
      </span>
    );
  }
  return (
    <span className={FACE} style={{ backgroundColor: cardTone(card) }}>
      <Image src={image} alt={decorative ? '' : `${label} card`} fill sizes={sizes} priority={priority} draggable={false} className="object-cover" />
    </span>
  );
}

/** Fee, points and the top features. Facts only: nothing here may look like a stored card number. */
export function CardBack({ card }: { card: CatalogCard }) {
  const top = backFeatures(card.features);
  return (
    <span className={`${FACE} text-white`} style={{ backgroundColor: cardTone(card) }}>
      <span className="flex h-full flex-col px-[18px] py-4 text-left">
        <span className="flex justify-between gap-3">
          <span>
            <span className={BACK_LABEL}>Annual fee</span>
            <span className="mt-0.5 block text-lg font-extrabold leading-tight">{formatAnnualFee(card.annual_fee)}</span>
          </span>
          {card.points_currency && (
            <span className="text-right">
              <span className={BACK_LABEL}>Points</span>
              <span className="mt-0.5 block text-[15px] font-bold leading-tight">{card.points_currency}</span>
            </span>
          )}
        </span>
        {top.length > 0 && (
          <>
            <span className={`mt-3.5 ${BACK_LABEL}`}>Top features</span>
            <span className="mt-1.5 flex flex-col gap-1.5">
              {top.map((f, i) => (
                <span key={i} className="text-[15px] font-bold leading-tight">{f.short_label}</span>
              ))}
            </span>
          </>
        )}
      </span>
    </span>
  );
}
