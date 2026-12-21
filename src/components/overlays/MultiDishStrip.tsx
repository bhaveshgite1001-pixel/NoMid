'use client';

import { X } from 'lucide-react';
import type { DishPinDTO } from '@/types/dish';
import { DietaryDot } from '@/components/ui/DietaryDot';
import { BlurHashImage } from '@/components/ui/BlurHashImage';

interface MultiDishStripProps {
  dishes: DishPinDTO[];
  title: string;
  onSelectDish: (dish: DishPinDTO) => void;
  onClose: () => void;
}

export function MultiDishStrip({
  dishes,
  title,
  onSelectDish,
  onClose,
}: MultiDishStripProps) {
  return (
    <section
      aria-label={`${dishes.length} dishes in ${title}`}
      className="animate-sheet-up fixed inset-x-0 bottom-0 z-30 safe-bottom px-3 pb-4 md:left-4 md:right-auto md:bottom-4 md:w-[min(560px,calc(100vw-32px))] md:px-0"
    >
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--color-primary)] px-3 py-1 font-display text-[12px] font-bold text-white shadow-sm">
          <span className="font-mono text-white/80">{dishes.length}</span>
          <span>dishes · {title}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dish strip"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text)] shadow-sm transition hover:bg-[var(--color-surface)] active:scale-95"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1">
        {dishes.map((dish) => (
          <button
            key={dish.id}
            type="button"
            onClick={() => onSelectDish(dish)}
            className="flex w-[224px] shrink-0 snap-start items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 text-left shadow-[0_8px_22px_rgba(12,12,9,0.1)] transition hover:-translate-y-0.5 hover:border-[var(--color-primary)]/40 active:scale-[0.98]"
          >
            <BlurHashImage
              src={dish.thumb_url}
              alt={dish.dish_name}
              blurhash={dish.blurhash}
              className="h-14 w-14 shrink-0 rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <span className="line-clamp-2 font-display text-[13px] font-bold leading-snug text-[var(--color-text)]">
                  {dish.dish_name}
                </span>
                <div className="mt-0.5">
                  <DietaryDot type={dish.dietary} size="sm" />
                </div>
              </div>
              <p className="mt-1 truncate text-[11px] font-medium text-[var(--color-text-muted)]">
                {dish.place_name}
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
