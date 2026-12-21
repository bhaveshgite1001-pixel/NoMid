'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoundingBox, DishDetailDTO, DishPinDTO } from '@/types/dish';
import type { RenderedMapNode } from '@/lib/geo/clustering';
import {
  BENGALURU_CENTER,
  BENGALURU_ZOOM,
  MapCanvas,
  type PendingGhostPin,
} from '@/components/map/MapCanvas';
import { TopSearchBar } from '@/components/overlays/TopSearchBar';
import { MapControls } from '@/components/overlays/MapControls';
import { DishDetailSheet } from '@/components/overlays/DishDetailSheet';
import { MultiDishStrip } from '@/components/overlays/MultiDishStrip';
import { DiscoveryPeekStrip } from '@/components/overlays/DiscoveryPeekStrip';
import { LocationPrompt } from '@/components/overlays/LocationPrompt';
import { SubmitDishModal } from '@/components/overlays/SubmitDishModal';
import { trackEvent } from '@/lib/analytics';

const LOCATION_PREF_KEY = 'nomid_location_pref_v1';

interface MapAppProps {
  initialDish: DishDetailDTO | null;
}

function pinToMinimalDetail(pin: DishPinDTO): DishDetailDTO {
  return {
    ...pin,
    description: 'Loading details...',
    best_time: null,
    photo_url: pin.thumb_url,
    og_image_url: null,
    credit_handle: null,
    created_at: '',
  };
}

export function MapApp({ initialDish }: MapAppProps) {
  const [bbox, setBbox] = useState<BoundingBox | null>(null);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({
    lat: BENGALURU_CENTER[1],
    lng: BENGALURU_CENTER[0],
  });

  const [viewportDishes, setViewportDishes] = useState<DishPinDTO[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  const [vegOnly, setVegOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DishPinDTO[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeFilterQuery, setActiveFilterQuery] = useState<string | null>(null);

  const [selectedDish, setSelectedDish] = useState<DishDetailDTO | null>(initialDish);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [stripState, setStripState] = useState<{ title: string; dishes: DishPinDTO[] } | null>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [pendingPin, setPendingPin] = useState<PendingGhostPin | null>(null);
  const [locationLabel, setLocationLabel] = useState('Bengaluru');
  const [isLocating, setIsLocating] = useState(false);
  const [locationPrompt, setLocationPrompt] = useState<{
    open: boolean;
    notice: string | null;
    focusInput: boolean;
    nonce: number;
  }>({ open: false, notice: null, focusInput: false, nonce: 0 });
  const [flyTarget, setFlyTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(
    initialDish
      ? { lat: initialDish.lat, lng: initialDish.lng, zoom: 15.5, nonce: 1 }
      : null
  );

  const bboxAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);

  // On first visit (no deep-linked dish and no saved preference), detect GPS permission:
  // - 'granted': silently center on user location
  // - 'denied' / 'prompt' / unsupported: open clean location/pincode prompt
  useEffect(() => {
    if (initialDish || typeof window === 'undefined') return;

    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(LOCATION_PREF_KEY);
    } catch {
      saved = null;
    }

    if (saved) {
      try {
        const parsed = JSON.parse(saved) as {
          mode?: string;
          lat?: number;
          lng?: number;
          zoom?: number;
          label?: string;
        };
        if (
          parsed.mode === 'area' &&
          typeof parsed.lat === 'number' &&
          typeof parsed.lng === 'number'
        ) {
          const timer = setTimeout(() => {
            if (parsed.label) {
              setLocationLabel(parsed.label.split(',')[0].trim());
            }
            setFlyTarget({
              lat: parsed.lat!,
              lng: parsed.lng!,
              zoom: parsed.zoom ?? 14.2,
              nonce: Date.now(),
            });
          }, 0);
          return () => clearTimeout(timer);
        }
        return;
      } catch {
        // Ignore corrupt storage
      }
    }

    let cancelled = false;
    const openPrompt = (notice: string | null, focusInput: boolean) => {
      if (cancelled) return;
      setLocationPrompt({ open: true, notice, focusInput, nonce: Date.now() });
    };

    const detectQuietly = () => {
      if (!navigator.geolocation) {
        openPrompt('Location detection is unavailable. Enter a pincode or area.', true);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLocation(coords);
          setLocationLabel('Near you');
          setFlyTarget({ lat: coords.lat, lng: coords.lng, zoom: 14.2, nonce: Date.now() });
        },
        () => {
          openPrompt('Location access was not provided. Enter a pincode or area.', true);
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
      );
    };

    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (cancelled) return;
          if (status.state === 'granted') {
            detectQuietly();
          } else if (status.state === 'denied') {
            openPrompt('Location access is blocked. Enter a pincode or area below.', true);
          } else {
            openPrompt(null, false);
          }
        })
        .catch(() => openPrompt(null, false));
    } else {
      const timer = setTimeout(() => openPrompt(null, false), 0);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [initialDish]);

  // Sync /?dish=<slug> into browser URL for seamless WhatsApp link sharing
  const syncDishUrl = useCallback((slug: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (slug) {
      url.searchParams.set('dish', slug);
    } else {
      url.searchParams.delete('dish');
    }
    window.history.replaceState({}, '', url.toString());
  }, []);

  // Fetch approved dishes inside current map viewport
  useEffect(() => {
    if (!bbox) return;

    bboxAbortRef.current?.abort();
    const controller = new AbortController();
    bboxAbortRef.current = controller;

    const params = new URLSearchParams({
      min_lat: bbox.minLat.toFixed(5),
      min_lng: bbox.minLng.toFixed(5),
      max_lat: bbox.maxLat.toFixed(5),
      max_lng: bbox.maxLng.toFixed(5),
      veg_only: String(vegOnly),
    });

    fetch(`/api/dishes?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.dishes)) return;
        setViewportDishes(data.dishes);
        setHasLoadedOnce(true);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          setHasLoadedOnce(true);
        }
      });

    return () => controller.abort();
  }, [bbox, vegOnly]);

  // Debounced instant search across dish_name, place_name, area, city
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    const timer = setTimeout(() => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearching(true);

      const params = new URLSearchParams({
        q: trimmed,
        veg_only: String(vegOnly),
      });

      fetch(`/api/dishes/search?${params.toString()}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data || !Array.isArray(data.dishes)) return;
          setSearchResults(data.dishes);
          setActiveFilterQuery(trimmed);
        })
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted) setIsSearching(false);
        });
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery, vegOnly]);

  const openDishByPin = useCallback(
    async (pin: DishPinDTO, shouldFly = true) => {
      setStripState(null);
      setSelectedDish((prev) => ({
        ...pinToMinimalDetail(pin),
        same_place_dishes:
          prev &&
          prev.place_name.toLowerCase() === pin.place_name.toLowerCase() &&
          prev.area.toLowerCase() === pin.area.toLowerCase()
            ? prev.same_place_dishes
            : undefined,
      }));
      setLoadingDetail(true);
      syncDishUrl(pin.slug);
      trackEvent('sheet_open', pin.slug);

      if (shouldFly) {
        setFlyTarget({ lat: pin.lat, lng: pin.lng, zoom: 15, nonce: Date.now() });
      }

      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;

      try {
        const res = await fetch(`/api/dishes/${encodeURIComponent(pin.slug)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const full = (await res.json()) as DishDetailDTO;
          setSelectedDish(full);
        }
      } catch {
        // Ignore aborted fetches
      } finally {
        if (!controller.signal.aborted) setLoadingDetail(false);
      }
    },
    [syncDishUrl]
  );

  const handleBoundsChange = useCallback(
    (nextBbox: BoundingBox, nextCenter: { lat: number; lng: number }) => {
      setBbox(nextBbox);
      setMapCenter(nextCenter);
    },
    []
  );

  const handleNodeClick = useCallback(
    (node: RenderedMapNode) => {
      if (node.kind === 'single') {
        openDishByPin(node.representative, false);
        return;
      }

      // Stacked pin or dense cluster -> open horizontal swipeable strip
      setSelectedDish(null);
      syncDishUrl(null);
      setStripState({
        title:
          node.kind === 'stack'
            ? node.representative.area
            : `Around ${node.representative.area}`,
        dishes: node.dishes,
      });
    },
    [openDishByPin, syncDishUrl]
  );

  const handleQueryChange = useCallback((nextQuery: string) => {
    setSearchQuery(nextQuery);
    if (nextQuery.trim().length < 2) {
      searchAbortRef.current?.abort();
      setSearchResults([]);
      setIsSearching(false);
      setActiveFilterQuery(null);
    }
  }, []);

  const handleClearSearch = useCallback(() => {
    searchAbortRef.current?.abort();
    setSearchQuery('');
    setSearchResults([]);
    setIsSearching(false);
    setActiveFilterQuery(null);
  }, []);

  const handleResetMap = useCallback(() => {
    handleClearSearch();
    setSelectedDish(null);
    setStripState(null);
    setLocationLabel('Bengaluru');
    syncDishUrl(null);
    setFlyTarget({
      lat: BENGALURU_CENTER[1],
      lng: BENGALURU_CENTER[0],
      zoom: BENGALURU_ZOOM,
      nonce: Date.now(),
    });
  }, [handleClearSearch, syncDishUrl]);

  const handleNearMe = useCallback(() => {
    trackEvent('near_me_click');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationPrompt({
        open: true,
        notice: 'Location detection is unavailable. Enter a pincode or area.',
        focusInput: true,
        nonce: Date.now(),
      });
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(coords);
        setLocationLabel('Near you');
        setFlyTarget({ lat: coords.lat, lng: coords.lng, zoom: 14.2, nonce: Date.now() });
        setIsLocating(false);
        try {
          window.localStorage.setItem(LOCATION_PREF_KEY, JSON.stringify({ mode: 'gps' }));
        } catch {
          // ignore storage errors
        }
      },
      () => {
        setIsLocating(false);
        setLocationPrompt({
          open: true,
          notice: 'Location access was not provided. Enter a pincode or area below.',
          focusInput: true,
          nonce: Date.now(),
        });
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  }, []);

  const handleSelectLocation = useCallback(
    (loc: { lat: number; lng: number; label: string; zoom: number; fromGps: boolean }) => {
      setLocationPrompt((prev) => ({ ...prev, open: false }));
      if (loc.fromGps) {
        setUserLocation({ lat: loc.lat, lng: loc.lng });
        setLocationLabel('Near you');
      } else {
        setLocationLabel(loc.label.split(',')[0].trim() || loc.label);
      }
      setFlyTarget({ lat: loc.lat, lng: loc.lng, zoom: loc.zoom, nonce: Date.now() });
      try {
        window.localStorage.setItem(
          LOCATION_PREF_KEY,
          JSON.stringify(
            loc.fromGps
              ? { mode: 'gps' }
              : { mode: 'area', lat: loc.lat, lng: loc.lng, zoom: loc.zoom, label: loc.label }
          )
        );
      } catch {
        // ignore storage errors
      }
    },
    []
  );

  const handleSkipLocation = useCallback(() => {
    setLocationPrompt((prev) => ({ ...prev, open: false }));
    try {
      window.localStorage.setItem(LOCATION_PREF_KEY, JSON.stringify({ mode: 'skipped' }));
    } catch {
      // ignore storage errors
    }
  }, []);

  const displayedDishes = useMemo(
    () => (activeFilterQuery ? searchResults : viewportDishes),
    [activeFilterQuery, searchResults, viewportDishes]
  );

  const showEmptyAreaPrompt =
    hasLoadedOnce && !activeFilterQuery && viewportDishes.length === 0;
  const hasActiveOverlay = Boolean(
    selectedDish || stripState || showSubmitModal || locationPrompt.open
  );
  const showPeekStrip = !hasActiveOverlay && displayedDishes.length > 0;

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[var(--color-surface)]">
      <MapCanvas
        dishes={displayedDishes}
        selectedSlug={selectedDish?.slug ?? null}
        userLocation={userLocation}
        pendingPin={pendingPin}
        flyTarget={flyTarget}
        onBoundsChange={handleBoundsChange}
        onNodeClick={handleNodeClick}
        onMapClick={() => {
          if (selectedDish) {
            setSelectedDish(null);
            syncDishUrl(null);
          }
          if (stripState) setStripState(null);
        }}
      />

      <TopSearchBar
        query={searchQuery}
        vegOnly={vegOnly}
        isSearching={isSearching}
        locationLabel={locationLabel}
        results={searchResults}
        activeFilterQuery={activeFilterQuery}
        onQueryChange={handleQueryChange}
        onVegToggle={() => setVegOnly((v) => !v)}
        onOpenLocation={() =>
          setLocationPrompt({
            open: true,
            notice: null,
            focusInput: false,
            nonce: Date.now(),
          })
        }
        onSelectDish={(dish) => openDishByPin(dish, true)}
        onClearSearch={handleClearSearch}
        onResetMap={handleResetMap}
      />

      <MapControls
        isLocating={isLocating}
        showEmptyAreaPrompt={showEmptyAreaPrompt}
        hasActiveOverlay={hasActiveOverlay}
        hasPeekStrip={showPeekStrip}
        onNearMe={handleNearMe}
        onOpenSubmit={() => setShowSubmitModal(true)}
      />

      {showPeekStrip && (
        <DiscoveryPeekStrip
          dishes={displayedDishes}
          onSelectDish={(dish) => openDishByPin(dish, true)}
        />
      )}

      {stripState && !selectedDish && (
        <MultiDishStrip
          title={stripState.title}
          dishes={stripState.dishes}
          onSelectDish={(dish) => openDishByPin(dish, false)}
          onClose={() => setStripState(null)}
        />
      )}

      {selectedDish && (
        <DishDetailSheet
          dish={selectedDish}
          loading={loadingDetail}
          onSelectDish={(pin) => openDishByPin(pin, false)}
          onClose={() => {
            setSelectedDish(null);
            syncDishUrl(null);
          }}
        />
      )}

      {showSubmitModal && (
        <SubmitDishModal
          initialCenter={mapCenter}
          onSubmitted={(submitted) => {
            setPendingPin({
              lat: submitted.lat,
              lng: submitted.lng,
              dish_name: submitted.dish_name,
              previewUrl: submitted.previewDataUrl,
            });
            setFlyTarget({
              lat: submitted.lat,
              lng: submitted.lng,
              zoom: 15.2,
              nonce: Date.now(),
            });
          }}
          onClose={() => setShowSubmitModal(false)}
        />
      )}

      {locationPrompt.open && (
        <LocationPrompt
          key={locationPrompt.nonce}
          initialNotice={locationPrompt.notice}
          focusInputInitially={locationPrompt.focusInput}
          onSelectLocation={handleSelectLocation}
          onSkip={handleSkipLocation}
        />
      )}
    </main>
  );
}
