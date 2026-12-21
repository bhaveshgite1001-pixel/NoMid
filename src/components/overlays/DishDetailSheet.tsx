'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Flag,
  MapPin,
  Maximize2,
  Share2,
  X,
} from 'lucide-react';
import type { DishDetailDTO, DishPinDTO } from '@/types/dish';
import { DietaryDot } from '@/components/ui/DietaryDot';
import { BlurHashImage } from '@/components/ui/BlurHashImage';
import { FullscreenPhoto } from '@/components/ui/FullscreenPhoto';
import { FlagIssuePopover } from '@/components/overlays/FlagIssuePopover';
import { buildGoogleMapsPlaceUrl } from '@/lib/geo/maps-link';
import { getBestTimeStatus } from '@/lib/geo/best-time';
import { trackEvent } from '@/lib/analytics';

interface DishDetailSheetProps {
  dish: DishDetailDTO;
  loading?: boolean;
  onSelectDish?: (dish: DishPinDTO) => void;
  onClose: () => void;
}

export function DishDetailSheet({
  dish,
  loading = false,
  onSelectDish,
  onClose,
}: DishDetailSheetProps) {
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [showFlagMenu, setShowFlagMenu] = useState(false);
  const [copied, setCopied] = useState(false);

  const samePlaceDishes = useMemo(
    () =>
      dish.same_place_dishes && dish.same_place_dishes.length > 1
        ? dish.same_place_dishes
        : [],
    [dish.same_place_dishes]
  );

  const timeStatus = useMemo(() => getBestTimeStatus(dish.best_time), [dish.best_time]);

  const dragStartY = useRef<number | null>(null);
  const heroSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [dragOffset, setDragOffset] = useState(0);

  // Auto-center active dish tab when cycling via arrows or hero swipe
  useEffect(() => {
    const activeBtn = tabRefs.current[dish.slug];
    activeBtn?.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' });
  }, [dish.slug]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showFullscreen) {
        onClose();
        return;
      }
      if (!showFullscreen && onSelectDish && samePlaceDishes.length > 1) {
        const currentIdx = samePlaceDishes.findIndex((d) => d.slug === dish.slug);
        if (currentIdx === -1) return;
        if (e.key === 'ArrowRight') {
          const next = samePlaceDishes[(currentIdx + 1) % samePlaceDishes.length];
          onSelectDish(next);
        } else if (e.key === 'ArrowLeft') {
          const prev =
            samePlaceDishes[(currentIdx - 1 + samePlaceDishes.length) % samePlaceDishes.length];
          onSelectDish(prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, showFullscreen, onSelectDish, samePlaceDishes, dish.slug]);

  const mapsPlaceUrl = buildGoogleMapsPlaceUrl({
    place_name: dish.place_name,
    area: dish.area,
    city: dish.city,
    lat: dish.lat,
    lng: dish.lng,
  });

  const handleOpenMaps = () => {
    trackEvent('directions_click', dish.slug);
  };

  const handleShare = async () => {
    trackEvent('share_click', dish.slug);
    const shareUrl = `${window.location.origin}/?dish=${encodeURIComponent(dish.slug)}`;
    const shareData = {
      title: `${dish.dish_name} · ${dish.place_name}`,
      text: `${dish.dish_name} at ${dish.place_name}, ${dish.area} — ${dish.description}`,
      url: shareUrl,
    };

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share(shareData);
        return;
      }
    } catch {
      // User cancelled native share sheet or unsupported; fall through to copy
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  const onSheetTouchStart = (e: React.TouchEvent) => {
    if (window.innerWidth >= 768) return;
    dragStartY.current = e.touches[0].clientY;
  };

  const onSheetTouchMove = (e: React.TouchEvent) => {
    if (dragStartY.current === null || window.innerWidth >= 768) return;
    const delta = e.touches[0].clientY - dragStartY.current;
    if (delta > 0) setDragOffset(delta);
  };

  const onSheetTouchEnd = () => {
    if (dragOffset > 90) {
      onClose();
    } else {
      setDragOffset(0);
    }
    dragStartY.current = null;
  };

  const onHeroTouchStart = (e: React.TouchEvent) => {
    heroSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    suppressClickRef.current = false;
  };

  const onHeroTouchEnd = (e: React.TouchEvent) => {
    if (!heroSwipeRef.current || !onSelectDish || samePlaceDishes.length <= 1) return;
    const dx = e.changedTouches[0].clientX - heroSwipeRef.current.x;
    const dy = e.changedTouches[0].clientY - heroSwipeRef.current.y;
    heroSwipeRef.current = null;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
      suppressClickRef.current = true;
      const currentIdx = samePlaceDishes.findIndex((d) => d.slug === dish.slug);
      if (currentIdx === -1) return;
      const nextIdx =
        dx < 0
          ? (currentIdx + 1) % samePlaceDishes.length
          : (currentIdx - 1 + samePlaceDishes.length) % samePlaceDishes.length;
      setShowFlagMenu(false);
      setCopied(false);
      onSelectDish(samePlaceDishes[nextIdx]);
    }
  };

  return (
    <>
      <aside
        aria-label={`${dish.dish_name} details`}
        style={
          dragOffset > 0
            ? { transform: `translateY(${dragOffset}px)`, transition: 'none' }
            : undefined
        }
        className="animate-sheet-up fixed inset-x-0 bottom-0 z-40 max-h-[84dvh] overflow-y-auto rounded-t-[24px] border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-[0_-12px_40px_rgba(12,12,9,0.16)] md:inset-x-auto md:bottom-auto md:left-4 md:top-[76px] md:max-h-[calc(100dvh-96px)] md:w-[380px] md:rounded-2xl md:border md:shadow-[0_18px_48px_rgba(12,12,9,0.14)]"
      >
        <div className="relative">
          {/* Mobile swipe-to-dismiss grab handle overlaid cleanly on hero */}
          <div
            className="absolute inset-x-0 top-0 z-20 flex justify-center pt-3 pb-2 md:hidden"
            onTouchStart={onSheetTouchStart}
            onTouchMove={onSheetTouchMove}
            onTouchEnd={onSheetTouchEnd}
          >
            <span className="h-1 w-10 rounded-full bg-white/90 shadow-sm" aria-hidden="true" />
          </div>

          {/* Snap-Story progress bars when the restaurant has multiple dishes */}
          {samePlaceDishes.length > 1 && (
            <div
              className="pointer-events-none absolute inset-x-3 top-6 z-20 flex gap-1 md:top-3 md:right-14"
              aria-hidden="true"
            >
              {samePlaceDishes.map((item) => {
                const active = item.slug === dish.slug;
                return (
                  <span
                    key={item.id}
                    className={`h-1 flex-1 rounded-full transition-all duration-200 ${
                      active ? 'bg-white shadow-sm' : 'bg-white/45'
                    }`}
                  />
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dish details"
            className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-primary)]/75 text-white backdrop-blur-sm transition hover:bg-[var(--color-primary)] active:scale-90"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Full-bleed Hero Photo (4:3, swipeable across same-place dishes, tap to expand) */}
          <button
            type="button"
            onTouchStart={onHeroTouchStart}
            onTouchEnd={onHeroTouchEnd}
            onClick={() => {
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              setShowFullscreen(true);
            }}
            className="group relative block w-full overflow-hidden"
            aria-label={`Expand photo of ${dish.dish_name}`}
          >
            <BlurHashImage
              src={dish.photo_url}
              alt={`${dish.dish_name} at ${dish.place_name}`}
              blurhash={dish.blurhash}
              priority
              className="aspect-[4/3] w-full bg-[var(--color-surface)]"
              imgClassName="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
            <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-[var(--color-primary)]/75 px-3 py-1 font-display text-[11px] font-semibold text-white backdrop-blur-sm">
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
              <span>Expand</span>
            </span>
          </button>
        </div>

        <div className="safe-bottom px-6 pb-6 pt-4">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-[24px] font-black leading-tight tracking-tight text-[var(--color-text)]">
              {dish.dish_name}
            </h1>
            <div className="mt-1.5">
              <DietaryDot type={dish.dietary} />
            </div>
          </div>

          <p className="mt-1 text-[14px] font-semibold text-[var(--color-text-muted)]">
            {dish.place_name} · {dish.area}
          </p>

          <p
            className={`mt-4 text-[15px] leading-relaxed text-[var(--color-text)] transition-opacity ${
              loading ? 'opacity-60' : 'opacity-100'
            }`}
          >
            {dish.description}
          </p>

          {dish.best_time && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 font-mono text-[12px] font-medium text-[var(--color-text)]">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>{dish.best_time}</span>
              </div>
              {timeStatus && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-display text-[11px] font-bold ${
                    timeStatus.state === 'open'
                      ? 'bg-[var(--color-success)]/12 text-[var(--color-success)]'
                      : timeStatus.state === 'closed'
                        ? 'bg-[var(--color-danger)]/10 text-[var(--color-danger)]'
                        : 'bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      timeStatus.state === 'open'
                        ? 'bg-[var(--color-success)]'
                        : timeStatus.state === 'closed'
                          ? 'bg-[var(--color-danger)]'
                          : 'bg-[var(--color-text-muted)]'
                    }`}
                  />
                  {timeStatus.label}
                </span>
              )}
            </div>
          )}

          {/* Horizontal scroll when the same restaurant has multiple iconic dishes */}
          {samePlaceDishes.length > 1 && onSelectDish && (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Also at {dish.place_name}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[var(--color-text-muted)]">
                  {samePlaceDishes.length} dishes
                </span>
              </div>
              <div
                className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1"
                role="tablist"
                aria-label={`Dishes at ${dish.place_name}`}
              >
                {samePlaceDishes.map((item) => {
                  const isActive = item.slug === dish.slug;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        tabRefs.current[item.slug] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        if (!isActive) {
                          setShowFlagMenu(false);
                          setCopied(false);
                          setDragOffset(0);
                          onSelectDish(item);
                        }
                      }}
                      className={`flex w-[168px] shrink-0 snap-start items-center gap-2 rounded-2xl border p-2 text-left transition duration-200 active:scale-95 ${
                        isActive
                          ? 'border-[var(--color-accent)] bg-[var(--color-surface)] shadow-sm'
                          : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-surface)]'
                      }`}
                    >
                      <BlurHashImage
                        src={item.thumb_url}
                        alt={item.dish_name}
                        blurhash={item.blurhash}
                        className="h-11 w-11 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 font-display text-[12px] font-bold leading-tight text-[var(--color-text)]">
                          {item.dish_name}
                        </p>
                        <div className="mt-1">
                          <DietaryDot type={item.dietary} size="sm" />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center gap-2">
            <a
              href={mapsPlaceUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleOpenMaps}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--color-primary)] px-6 font-display text-[14px] font-bold text-white transition hover:opacity-90 active:scale-[0.98]"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>Open in Maps</span>
            </a>

            <button
              type="button"
              onClick={handleShare}
              aria-label={copied ? 'Share link copied' : 'Copy share link'}
              title={copied ? 'Copied' : 'Share'}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                copied
                  ? 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-border)]/60'
              }`}
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Share2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowFlagMenu((v) => !v)}
                aria-label="Report an issue"
                aria-expanded={showFlagMenu}
                title="Report issue"
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                  showFlagMenu
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-border)]/60'
                }`}
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
              </button>

              {showFlagMenu && (
                <FlagIssuePopover
                  dishId={dish.id}
                  onClose={() => setShowFlagMenu(false)}
                />
              )}
            </div>
          </div>

          {copied && (
            <p
              role="status"
              className="mt-2 text-center text-xs font-semibold text-[var(--color-success)]"
            >
              Link copied. Paste into WhatsApp to share.
            </p>
          )}

          {dish.credit_handle && (
            <p className="mt-4 font-mono text-[12px] text-[var(--color-text-muted)]">
              Spotted by <span className="font-semibold text-[var(--color-text)]">{dish.credit_handle}</span>
            </p>
          )}
        </div>
      </aside>

      {showFullscreen && (
        <FullscreenPhoto
          src={dish.photo_url}
          alt={`${dish.dish_name} at ${dish.place_name}`}
          blurhash={dish.blurhash}
          onClose={() => setShowFullscreen(false)}
        />
      )}
    </>
  );
}
