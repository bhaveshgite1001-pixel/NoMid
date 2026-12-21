'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import type { DishPinDTO } from '@/types/dish';
import { DietaryDot } from '@/components/ui/DietaryDot';

interface TopSearchBarProps {
  query: string;
  vegOnly: boolean;
  isSearching: boolean;
  locationLabel: string;
  results: DishPinDTO[];
  activeFilterQuery: string | null;
  onQueryChange: (q: string) => void;
  onVegToggle: () => void;
  onOpenLocation: () => void;
  onSelectDish: (dish: DishPinDTO) => void;
  onClearSearch: () => void;
  onResetMap: () => void;
}

export function TopSearchBar({
  query,
  vegOnly,
  isSearching,
  locationLabel,
  results,
  activeFilterQuery,
  onQueryChange,
  onVegToggle,
  onOpenLocation,
  onSelectDish,
  onClearSearch,
  onResetMap,
}: TopSearchBarProps) {
  const [focused, setFocused] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const showDropdown = focused && query.trim().length >= 2;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 safe-top px-3 md:px-4">
      <div
        ref={wrapperRef}
        className="pointer-events-auto mx-auto flex max-w-xl items-center gap-2"
      >
        <div className="relative flex-1">
          <div className="nomid-glass flex h-12 items-center gap-3 rounded-full px-4 transition focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-secondary)]/25">
            <button
              type="button"
              onClick={onResetMap}
              className="inline-flex shrink-0 items-center gap-1.5 font-display text-[13px] font-black tracking-tight text-[var(--color-primary)] transition hover:opacity-75"
              aria-label="NoMid home — reset map view"
            >
              <span className="h-2 w-2 rounded-full bg-[var(--color-accent)]" aria-hidden="true" />
              <span className="sm:hidden">NM</span>
              <span className="hidden sm:inline">NoMid</span>
            </button>
            <span className="h-4 w-px bg-[var(--color-border)]" aria-hidden="true" />
            <Search className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
            <input
              type="search"
              role="combobox"
              aria-autocomplete="list"
              value={query}
              onFocus={() => setFocused(true)}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search dish, stall, or area"
              aria-label="Search dishes, stalls, or areas"
              aria-expanded={showDropdown}
              aria-controls="dish-search-results"
              className="w-full min-w-0 bg-transparent text-[14px] font-medium text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {isSearching ? (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-[var(--color-secondary)]"
                aria-label="Searching"
              />
            ) : query.length > 0 ? (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Clear search"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text-muted)] transition hover:bg-[var(--color-border)] hover:text-[var(--color-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {showDropdown && (
            <div
              id="dish-search-results"
              className="absolute left-0 right-0 top-[calc(100%+8px)] max-h-[55dvh] overflow-y-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-2 shadow-[0_16px_40px_rgba(12,12,9,0.14)]"
            >
              {results.length === 0 && !isSearching ? (
                <div className="px-4 py-6 text-center text-sm text-[var(--color-text-muted)]">
                  No matches for &ldquo;{query.trim()}&rdquo;. Try another dish or area.
                </div>
              ) : (
                <ul role="listbox" aria-label="Matching dishes" className="space-y-1">
                  {results.map((dish) => (
                    <li key={dish.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected="false"
                        onClick={() => {
                          setFocused(false);
                          onSelectDish(dish);
                        }}
                        className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-[var(--color-surface)] active:bg-[var(--color-border)]/50"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={dish.thumb_url}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-lg border border-[var(--color-border)] object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-display text-sm font-bold text-[var(--color-text)]">
                              {dish.dish_name}
                            </span>
                            <DietaryDot type={dish.dietary} size="sm" />
                          </div>
                          <p className="truncate text-xs text-[var(--color-text-muted)]">
                            {dish.place_name} · {dish.area}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Single Optional Filter Pill: Veg Only */}
        <button
          type="button"
          onClick={onVegToggle}
          aria-pressed={vegOnly}
          className={`flex h-12 shrink-0 items-center gap-2 rounded-full px-4 font-display text-[13px] font-bold transition active:scale-90 ${
            vegOnly
              ? 'border border-[var(--color-success)] bg-[var(--color-success)] text-white shadow-[0_10px_24px_rgba(22,163,74,0.28)] hover:brightness-95'
              : 'nomid-glass text-[var(--color-text)] hover:bg-white'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-[1.5px] bg-white ${
              vegOnly ? 'border-white' : 'border-[var(--color-success)]'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-success)]" />
          </span>
          <span>Veg</span>
        </button>
      </div>

      {/* Snap Map–style area switcher pill right below search */}
      <div className="pointer-events-none mx-auto mt-2 flex max-w-xl items-center justify-center gap-2">
        <button
          type="button"
          onClick={onOpenLocation}
          className="nomid-glass pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-[12px] font-bold text-[var(--color-text)] transition hover:scale-[1.03] hover:bg-white active:scale-95"
          aria-label={`Change location, currently ${locationLabel}`}
        >
          <MapPin className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
          <span className="max-w-[180px] truncate">{locationLabel}</span>
        </button>

        {activeFilterQuery && (
          <div className="pointer-events-auto flex w-fit items-center gap-2 rounded-full bg-[var(--color-primary)] px-3 py-1 text-xs font-medium text-white shadow-sm">
            <span>&ldquo;{activeFilterQuery}&rdquo;</span>
            <span className="font-mono text-white/80">{results.length}</span>
            <button
              type="button"
              onClick={onClearSearch}
              className="rounded-full p-0.5 text-white/80 transition hover:text-white"
              aria-label="Clear active search filter"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
