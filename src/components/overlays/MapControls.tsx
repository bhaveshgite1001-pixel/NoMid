'use client';

import { Camera, Crosshair, Loader2 } from 'lucide-react';

interface MapControlsProps {
  isLocating: boolean;
  showEmptyAreaPrompt: boolean;
  hasActiveOverlay: boolean;
  hasPeekStrip: boolean;
  onNearMe: () => void;
  onOpenSubmit: () => void;
}

export function MapControls({
  isLocating,
  showEmptyAreaPrompt,
  hasActiveOverlay,
  hasPeekStrip,
  onNearMe,
  onOpenSubmit,
}: MapControlsProps) {
  return (
    <>
      {showEmptyAreaPrompt && !hasActiveOverlay && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-4 md:bottom-8">
          <button
            type="button"
            onClick={onOpenSubmit}
            className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3 text-center text-[13px] font-medium text-[var(--color-text)] shadow-[0_8px_24px_rgba(12,12,9,0.12)] transition hover:border-[var(--color-primary)] active:scale-[0.98]"
          >
            <span>No dishes here yet.</span>
            <span className="font-display font-bold text-[var(--color-accent)] underline underline-offset-2">
              Add the first one
            </span>
          </button>
        </div>
      )}

      {/* Comfortable thumb-zone placement cleanly above the compact Story Rail */}
      <div
        className={`fixed right-3 z-20 flex flex-col items-end gap-2 safe-bottom transition-all duration-200 md:right-4 ${
          hasActiveOverlay
            ? 'pointer-events-none opacity-0 md:pointer-events-auto md:opacity-100'
            : 'opacity-100'
        } ${hasPeekStrip && !hasActiveOverlay ? 'bottom-[124px] md:bottom-[132px]' : 'bottom-5'}`}
      >
        <button
          type="button"
          onClick={onNearMe}
          disabled={isLocating}
          aria-label="Center map near me"
          title="Near Me"
          className="nomid-glass flex h-12 w-12 items-center justify-center rounded-full text-[var(--color-text)] transition duration-200 hover:scale-105 hover:bg-white active:scale-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLocating ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent)]" aria-label="Locating" />
          ) : (
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSubmit}
          className="flex h-12 items-center gap-2 rounded-full bg-[var(--color-primary)] px-4 font-display text-[13px] font-bold text-white shadow-[0_12px_28px_rgba(12,12,9,0.28)] transition duration-200 hover:scale-105 hover:opacity-95 active:scale-90"
        >
          <Camera className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
          <span>Add Dish</span>
        </button>
      </div>
    </>
  );
}
