'use client';

import { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, X } from 'lucide-react';
import { BENGALURU_PINCODES } from '@/lib/geo/pincode-lookup';

const QUICK_AREAS: Array<{ chip: string; lat: number; lng: number; zoom: number; label: string }> = [
  { chip: 'VV Puram', lat: 12.9488, lng: 77.5754, zoom: 15.5, label: 'VV Puram Food Street, Bengaluru' },
  { chip: 'Malleswaram', ...BENGALURU_PINCODES['560003'] },
  { chip: 'Indiranagar', ...BENGALURU_PINCODES['560038'] },
  { chip: 'Koramangala', ...BENGALURU_PINCODES['560034'] },
];

interface LocationResult {
  lat: number;
  lng: number;
  label: string;
  zoom: number;
  fromGps: boolean;
}

interface LocationPromptProps {
  initialNotice?: string | null;
  focusInputInitially?: boolean;
  onSelectLocation: (loc: LocationResult) => void;
  onSkip: () => void;
}

export function LocationPrompt({
  initialNotice = null,
  focusInputInitially = false,
  onSelectLocation,
  onSkip,
}: LocationPromptProps) {
  const [input, setInput] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusInputInitially) {
      inputRef.current?.focus();
    }
  }, [focusInputInitially]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSkip]);

  const handleUseGps = () => {
    setError(null);
    setNotice(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setNotice('Location detection is unavailable here. Enter a pincode or area.');
      inputRef.current?.focus();
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        onSelectLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your location',
          zoom: 14.2,
          fromGps: true,
        });
      },
      () => {
        setGpsLoading(false);
        setNotice('Location access was not provided. Enter your pincode or area below.');
        inputRef.current?.focus();
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 }
    );
  };

  const handleSubmitArea = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (q.length < 2) {
      setError('Enter a 6-digit pincode or area name.');
      inputRef.current?.focus();
      return;
    }

    setLookupLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/utils/geocode?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not find that location.');
      }

      onSelectLocation({
        lat: data.lat,
        lng: data.lng,
        label: data.label || q,
        zoom: data.zoom || 14.2,
        fromGps: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Try another pincode or area.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--color-primary)]/40 p-3 backdrop-blur-[2px] md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-prompt-title"
      onClick={onSkip}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up safe-bottom w-full max-w-sm rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 shadow-[0_20px_50px_rgba(12,12,9,0.2)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="location-prompt-title"
              className="font-display text-[20px] font-black leading-tight tracking-tight text-[var(--color-text)]"
            >
              Find dishes near you
            </h2>
            <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
              Detect your location, or enter a pincode or area.
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Close location prompt"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] transition hover:bg-[var(--color-border)]/60 active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* GPS primary button */}
        <button
          type="button"
          onClick={handleUseGps}
          disabled={gpsLoading || lookupLoading}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-primary)] px-4 font-display text-[14px] font-bold text-white transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {gpsLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Detecting location...</span>
            </>
          ) : (
            <>
              <Crosshair className="h-4 w-4" aria-hidden="true" />
              <span>Use my location</span>
            </>
          )}
        </button>

        {/* Calm notice when GPS is denied/unavailable */}
        {notice && (
          <p
            role="status"
            className="mt-3 rounded-xl border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 px-3 py-2 text-xs font-medium text-[var(--color-text)]"
          >
            {notice}
          </p>
        )}

        {/* Divider */}
        <div className="my-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-[var(--color-border)]" aria-hidden="true" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            or
          </span>
          <span className="h-px flex-1 bg-[var(--color-border)]" aria-hidden="true" />
        </div>

        {/* Pincode / Area fallback form */}
        <form onSubmit={handleSubmitArea} className="space-y-3">
          <label htmlFor="pincode-area-input" className="sr-only">
            Pincode or area name
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <MapPin
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                id="pincode-area-input"
                type="text"
                inputMode="search"
                autoComplete="postal-code"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="560003 or Malleswaram"
                className="h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] pl-9 pr-3 font-mono text-[13px] font-medium text-[var(--color-text)] placeholder:font-sans placeholder:text-[var(--color-text-muted)] transition focus:border-[var(--color-primary)] focus:bg-[var(--color-surface-elevated)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-secondary)]/25"
              />
            </div>
            <button
              type="submit"
              disabled={lookupLoading || gpsLoading}
              className="flex h-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-primary)] bg-[var(--color-surface-elevated)] px-4 font-display text-[13px] font-bold text-[var(--color-text)] transition hover:bg-[var(--color-primary)] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {lookupLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-label="Searching" />
              ) : (
                'Go'
              )}
            </button>
          </div>

          {error && (
            <p role="alert" className="text-xs font-semibold text-[var(--color-danger)]">
              {error}
            </p>
          )}
        </form>

        {/* 1-tap Bengaluru food hub shortcuts */}
        <div className="mt-4">
          <p className="mb-2 font-display text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
            Popular food areas
          </p>
          <div className="flex flex-wrap gap-2">
            {QUICK_AREAS.map((area) => (
              <button
                key={area.chip}
                type="button"
                onClick={() =>
                  onSelectLocation({
                    lat: area.lat,
                    lng: area.lng,
                    label: area.label,
                    zoom: area.zoom,
                    fromGps: false,
                  })
                }
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1 font-display text-xs font-bold text-[var(--color-text)] transition hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-elevated)] active:scale-95"
              >
                {area.chip}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="mt-4 w-full rounded-lg py-2 text-center text-xs font-semibold text-[var(--color-text-muted)] transition hover:text-[var(--color-text)]"
        >
          Browse all of Bengaluru instead
        </button>
      </div>
    </div>
  );
}
