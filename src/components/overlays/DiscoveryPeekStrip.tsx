'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { DishPinDTO } from '@/types/dish';
import { DietaryDot } from '@/components/ui/DietaryDot';
import { BlurHashImage } from '@/components/ui/BlurHashImage';

interface DiscoveryPeekStripProps {
  dishes: DishPinDTO[];
  onSelectDish: (dish: DishPinDTO) => void;
}

/**
 * Compact Snap Map–style horizontal Story Rail along the bottom edge.
 * Defaults to compact 56px story bubbles (~104px total height) to keep the map
 * breathable and FABs in the mobile thumb zone; expands to 4:3 cards on tap.
 */
export function DiscoveryPeekStrip({ dishes, onSelectDish }: DiscoveryPeekStripProps) {
  const [expanded, setExpanded] = useState(false);

  const featured = useMemo(() => {
    const seenThumbs = new Set<string>();
    const diverse: DishPinDTO[] = [];
    const overflow: DishPinDTO[] = [];

    for (const dish of dishes) {
      if (!seenThumbs.has(dish.thumb_url)) {
        seenThumbs.add(dish.thumb_url);
        diverse.push(dish);
      } else {
        overflow.push(dish);
      }
    }

    return [...diverse, ...overflow].slice(0, 14);
  }, [dishes]);

  if (featured.length === 0) return null;

  return (
    <section
      aria-label="Dishes in current map view"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 safe-bottom px-3 pb-3 md:px-4"
    >
      <div className="pointer-events-auto mb-2 flex items-center gap-2 px-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-2 rounded-full bg-[var(--color-primary)] px-3 py-1 font-display text-[11px] font-bold tracking-tight text-white shadow-sm transition hover:opacity-90 active:scale-95"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" aria-hidden="true" />
          <span>In view</span>
          <span className="font-mono font-semibold text-white/80">{dishes.length}</span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-white/80" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-white/80" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded ? (
        <div className="no-scrollbar pointer-events-auto flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 pr-4">
          {featured.map((dish) => {
            const cardPhoto = dish.thumb_url.replace('/dishes/thumb/', '/dishes/full/');
            return (
              <button
                key={dish.id}
                type="button"
                onClick={() => onSelectDish(dish)}
                className="group flex w-[152px] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] border-2 border-[var(--color-surface-elevated)] bg-[var(--color-surface-elevated)] text-left shadow-[0_10px_24px_rgba(12,12,9,0.14)] transition duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1.5 hover:scale-[1.02] hover:shadow-[0_16px_32px_rgba(12,12,9,0.2)] active:scale-95 md:w-[164px]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--color-surface)]">
                  <BlurHashImage
                    src={cardPhoto}
                    alt={dish.dish_name}
                    blurhash={dish.blurhash}
                    className="h-full w-full"
                    imgClassName="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute right-2 top-2">
                    <DietaryDot type={dish.dietary} size="sm" />
                  </div>
                </div>
                <div className="p-2.5">
                  <p className="truncate font-display text-[12.5px] font-bold leading-tight text-[var(--color-text)]">
                    {dish.dish_name}
                  </p>
                  <p className="mt-1 truncate text-[11px] font-medium text-[var(--color-text-muted)]">
                    {dish.area}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="no-scrollbar pointer-events-auto flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 pr-4">
          {featured.map((dish) => (
            <button
              key={dish.id}
              type="button"
              onClick={() => onSelectDish(dish)}
              className="group flex w-[72px] shrink-0 snap-start flex-col items-center gap-1 text-center transition duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 active:scale-90"
            >
              <div className="relative h-14 w-14 rounded-full border-[2.5px] border-[var(--color-surface-elevated)] bg-[var(--color-surface-elevated)] p-0.5 shadow-[0_8px_20px_rgba(12,12,9,0.16)] ring-1 ring-[var(--color-accent)]/30 transition group-hover:ring-2 group-hover:ring-[var(--color-accent)]">
                <BlurHashImage
                  src={dish.thumb_url}
                  alt={dish.dish_name}
                  blurhash={dish.blurhash}
                  className="h-full w-full rounded-full"
                />
                <span className="absolute -bottom-0.5 -right-0.5">
                  <DietaryDot type={dish.dietary} size="sm" />
                </span>
              </div>
              <span className="w-full truncate rounded-full bg-[var(--color-surface-elevated)]/92 px-1.5 py-0.5 font-display text-[10.5px] font-bold text-[var(--color-text)] shadow-sm">
                {dish.dish_name.split(' ').slice(0, 2).join(' ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
