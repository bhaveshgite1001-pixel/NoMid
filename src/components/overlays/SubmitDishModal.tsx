'use client';

import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  Camera,
  CheckCircle2,
  Link2,
  Loader2,
  MapPin,
  X,
} from 'lucide-react';
import type { DietaryType } from '@/types/dish';
import { compressDishPhotoClient } from '@/lib/images/client-compress';
import { extractCoordsFromMapsUrl } from '@/lib/geo/maps-link';
import { FALLBACK_MINIMAL_STYLE, muteMapStyle } from '@/lib/geo/map-style';
import { ensureMapLibreWorker } from '@/lib/geo/ensure-worker';

interface SubmitDishModalProps {
  initialCenter: { lat: number; lng: number };
  onSubmitted?: (pending: {
    lat: number;
    lng: number;
    dish_name: string;
    previewDataUrl: string;
  }) => void;
  onClose: () => void;
}

const MAP_STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/bright';

const INPUT_CLASS =
  'h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 text-sm font-medium text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition focus:border-[var(--color-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-secondary)]/25';

export function SubmitDishModal({
  initialCenter,
  onSubmitted,
  onClose,
}: SubmitDishModalProps) {
  const [dishName, setDishName] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [description, setDescription] = useState('');
  const [bestTime, setBestTime] = useState('');
  const [dietary, setDietary] = useState<DietaryType>('veg');
  const [creditHandle, setCreditHandle] = useState('');
  const [ownPhotoConfirmed, setOwnPhotoConfirmed] = useState(false);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(initialCenter);
  const [mapsLink, setMapsLink] = useState('');
  const [resolvingLink, setResolvingLink] = useState(false);
  const [linkStatus, setLinkStatus] = useState<string | null>(null);

  const [compressedFile, setCompressedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const miniMapElRef = useRef<HTMLDivElement | null>(null);
  const miniMapRef = useRef<maplibregl.Map | null>(null);
  const pinMarkerRef = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!miniMapElRef.current || miniMapRef.current) return;

    let cancelled = false;
    ensureMapLibreWorker();
    const map = new maplibregl.Map({
      container: miniMapElRef.current,
      style: FALLBACK_MINIMAL_STYLE,
      center: [initialCenter.lng, initialCenter.lat],
      zoom: 14,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
    });
    miniMapRef.current = map;

    const marker = new maplibregl.Marker({ draggable: true, color: '#0C0C09' })
      .setLngLat([initialCenter.lng, initialCenter.lat])
      .addTo(map);
    pinMarkerRef.current = marker;

    marker.on('dragend', () => {
      const pos = marker.getLngLat();
      setCoords({ lat: Number(pos.lat.toFixed(6)), lng: Number(pos.lng.toFixed(6)) });
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      marker.setLngLat([e.lngLat.lng, e.lngLat.lat]);
      setCoords({ lat: Number(e.lngLat.lat.toFixed(6)), lng: Number(e.lngLat.lng.toFixed(6)) });
    });

    fetch(MAP_STYLE_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) map.setStyle(muteMapStyle(json, 'picker'), { diff: false });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      marker.remove();
      map.remove();
      miniMapRef.current = null;
      pinMarkerRef.current = null;
    };
  }, [initialCenter.lat, initialCenter.lng]);

  const moveMiniPin = (lat: number, lng: number) => {
    setCoords({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    pinMarkerRef.current?.setLngLat([lng, lat]);
    miniMapRef.current?.flyTo({ center: [lng, lat], zoom: 15.5, duration: 450 });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    setError(null);
    try {
      const webp = await compressDishPhotoClient(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setCompressedFile(webp);
      setPreviewUrl(URL.createObjectURL(webp));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setCompressing(false);
    }
  };

  const handleResolveLink = async () => {
    const raw = mapsLink.trim();
    if (!raw) return;

    setLinkStatus(null);
    setError(null);

    const direct = extractCoordsFromMapsUrl(raw);
    if (direct) {
      moveMiniPin(direct.lat, direct.lng);
      setLinkStatus('Pin updated from link.');
      return;
    }

    setResolvingLink(true);
    try {
      const res = await fetch('/api/utils/resolve-maps-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not read link.');
      moveMiniPin(data.lat, data.lng);
      setLinkStatus('Pin updated from Google Maps link.');
    } catch (err) {
      setLinkStatus(err instanceof Error ? err.message : 'Drag the pin directly instead.');
    } finally {
      setResolvingLink(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!compressedFile) {
      setError('Upload a dish photo first.');
      return;
    }
    if (!ownPhotoConfirmed) {
      setError('Confirm this is your own original photo.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('photo', compressedFile);
      formData.append('dish_name', dishName);
      formData.append('place_name', placeName);
      formData.append('area', area);
      formData.append('city', city);
      formData.append('dietary', dietary);
      formData.append('description', description);
      if (bestTime.trim()) formData.append('best_time', bestTime.trim());
      formData.append('lat', String(coords.lat));
      formData.append('lng', String(coords.lng));
      if (creditHandle.trim()) formData.append('credit_handle', creditHandle.trim());
      formData.append('own_photo_confirmed', 'true');

      const res = await fetch('/api/submissions', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');

      if (onSubmitted) {
        const reader = new FileReader();
        reader.onload = () => {
          onSubmitted({
            lat: coords.lat,
            lng: coords.lng,
            dish_name: dishName.trim(),
            previewDataUrl: typeof reader.result === 'string' ? reader.result : '',
          });
        };
        reader.readAsDataURL(compressedFile);
      }

      setSuccessMsg(data.message || 'Queued for quick review before going live.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--color-primary)]/45 backdrop-blur-[2px] md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-dish-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] bg-[var(--color-surface-elevated)] shadow-2xl md:max-w-lg md:rounded-2xl md:border md:border-[var(--color-border)]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/95 px-6 py-4 backdrop-blur-sm">
          <div>
            <h2
              id="submit-dish-title"
              className="font-display text-[18px] font-black tracking-tight text-[var(--color-text)]"
            >
              Add a dish
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              No login required. Reviewed before appearing on the map.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close submission modal"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] transition hover:bg-[var(--color-border)]/60 active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {successMsg ? (
          <div className="safe-bottom px-6 py-8 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[var(--color-success)]" aria-hidden="true" />
            <h3 className="mt-4 font-display text-lg font-bold text-[var(--color-text)]">
              Dish submitted
            </h3>
            <p className="mt-2 text-sm text-[var(--color-text-muted)]">{successMsg}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 h-11 rounded-full bg-[var(--color-primary)] px-6 font-display text-sm font-bold text-white transition hover:opacity-90 active:scale-95"
            >
              Back to map
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="safe-bottom space-y-6 px-6 py-6">
            {/* 1. Dish Photo */}
            <div>
              <span className="mb-2 block font-display text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                1. Dish photo
              </span>
              <label className="relative flex aspect-[16/9] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[var(--color-text-muted)]/50 bg-[var(--color-surface)] transition hover:border-[var(--color-primary)]">
                {previewUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Selected dish preview"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-2 right-2 rounded-full bg-[var(--color-primary)]/85 px-3 py-1 font-mono text-[11px] font-semibold text-white">
                      {compressedFile
                        ? `${Math.round(compressedFile.size / 1024)} KB WebP · Change`
                        : 'Change'}
                    </span>
                  </>
                ) : compressing ? (
                  <div className="flex flex-col items-center gap-2 text-[var(--color-text-muted)]">
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--color-secondary)]" aria-hidden="true" />
                    <span className="text-xs font-medium">Compressing under 150 KB...</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 px-4 text-center text-[var(--color-text-muted)]">
                    <Camera className="h-6 w-6 text-[var(--color-text)]" aria-hidden="true" />
                    <span className="font-display text-sm font-bold text-[var(--color-text)]">
                      Upload dish photo
                    </span>
                    <span className="text-xs">WebP compression · EXIF stripped</span>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
            </div>

            {/* 2. Dish & Stall */}
            <div className="space-y-3">
              <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                2. Dish and stall
              </span>
              <input
                type="text"
                required
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                placeholder="Dish name (e.g. Benne Masala Dosa)"
                aria-label="Dish name"
                maxLength={80}
                className={INPUT_CLASS}
              />
              <input
                type="text"
                required
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="Stall or place name (e.g. CTR Shri Sagar)"
                aria-label="Place or stall name"
                maxLength={100}
                className={INPUT_CLASS}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Area (e.g. Malleswaram)"
                  aria-label="Area or locality"
                  maxLength={80}
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  aria-label="City"
                  maxLength={60}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* 3. Location Picker */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  3. Location
                </span>
                <span className="flex items-center gap-1 font-mono text-[12px] text-[var(--color-text-muted)]">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                </span>
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2
                    className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={mapsLink}
                    onChange={(e) => setMapsLink(e.target.value)}
                    placeholder="Paste Google Maps share link"
                    aria-label="Google Maps share link"
                    className={`${INPUT_CLASS} h-10 pl-8 text-xs`}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleResolveLink}
                  disabled={resolvingLink || !mapsLink.trim()}
                  className="h-10 shrink-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 font-display text-xs font-bold text-[var(--color-text)] transition hover:bg-[var(--color-border)]/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resolvingLink ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-secondary)]" aria-label="Resolving link" />
                  ) : (
                    'Locate'
                  )}
                </button>
              </div>
              {linkStatus && (
                <p role="status" className="text-xs font-medium text-[var(--color-text-muted)]">
                  {linkStatus}
                </p>
              )}
              <div
                ref={miniMapElRef}
                className="h-40 w-full overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]"
              />
              <p className="text-xs text-[var(--color-text-muted)]">
                Tap the map or drag the pin onto the exact stall.
              </p>
            </div>

            {/* 4. 2-Line Description + Timing + Dietary */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  4. 2-line pitch
                </span>
                <span
                  className={`font-mono text-[12px] font-semibold ${
                    description.length >= 130
                      ? 'text-[var(--color-warning)]'
                      : 'text-[var(--color-text-muted)]'
                  }`}
                >
                  {description.length}/140
                </span>
              </div>
              <textarea
                required
                rows={2}
                maxLength={140}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Flavor, texture, or ordering tip. Max 140 characters."
                aria-label="Two-line dish description"
                className="w-full resize-none rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 text-sm font-medium text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition focus:border-[var(--color-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-secondary)]/25"
              />
              <input
                type="text"
                maxLength={80}
                value={bestTime}
                onChange={(e) => setBestTime(e.target.value)}
                placeholder="Best time (e.g. 7:30 AM – 12:30 PM · Closed Mon)"
                aria-label="Best time to visit"
                className={INPUT_CLASS}
              />
              <div className="flex gap-2" role="radiogroup" aria-label="Dietary type">
                {(
                  [
                    { value: 'veg', label: 'Veg', token: 'border-[var(--color-success)] text-[var(--color-success)]' },
                    { value: 'egg', label: 'Egg', token: 'border-[var(--color-warning)] text-[var(--color-warning)]' },
                    { value: 'non_veg', label: 'Non-Veg', token: 'border-[var(--color-danger)] text-[var(--color-danger)]' },
                  ] as const
                ).map((option) => {
                  const active = dietary === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDietary(option.value)}
                      className={`flex-1 rounded-full border py-2 font-display text-xs font-bold transition active:scale-95 ${
                        active
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                          : `${option.token} bg-[var(--color-surface-elevated)] hover:bg-[var(--color-surface)]`
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Credit & Ownership */}
            <div className="space-y-3">
              <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                5. Credit and ownership
              </span>
              <input
                type="text"
                maxLength={40}
                value={creditHandle}
                onChange={(e) => setCreditHandle(e.target.value)}
                placeholder="Optional @handle"
                aria-label="Optional credit handle"
                className={INPUT_CLASS}
              />
              <label className="flex cursor-pointer items-start gap-2 text-xs leading-snug text-[var(--color-text-muted)]">
                <input
                  type="checkbox"
                  checked={ownPhotoConfirmed}
                  onChange={(e) => setOwnPhotoConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[var(--color-border)] accent-[var(--color-primary)]"
                />
                <span>I confirm this is my own original photo.</span>
              </label>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-[var(--color-danger)]/25 bg-[var(--color-danger)]/10 px-4 py-3 text-xs font-semibold text-[var(--color-danger)]"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || compressing}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-primary)] font-display text-sm font-bold text-white transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Submitting...</span>
                </>
              ) : (
                <span>Submit for review</span>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
