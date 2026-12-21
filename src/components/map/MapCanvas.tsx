'use client';

import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { BoundingBox, DishPinDTO } from '@/types/dish';
import { computeMapNodes, type RenderedMapNode } from '@/lib/geo/clustering';
import { FALLBACK_MINIMAL_STYLE, muteMapStyle } from '@/lib/geo/map-style';
import { ensureMapLibreWorker } from '@/lib/geo/ensure-worker';
import { createDishPinElement } from '@/components/map/DishPin';

// Default Bengaluru center framed tightly across Malleswaram, VV Puram, Indiranagar & Koramangala
export const BENGALURU_CENTER: [number, number] = [77.5935, 12.9585];
export const BENGALURU_ZOOM = 12.6;

export interface PendingGhostPin {
  lat: number;
  lng: number;
  dish_name: string;
  previewUrl: string;
}

interface MapCanvasProps {
  dishes: DishPinDTO[];
  selectedSlug: string | null;
  userLocation: { lat: number; lng: number } | null;
  pendingPin?: PendingGhostPin | null;
  flyTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  onBoundsChange: (bbox: BoundingBox, center: { lat: number; lng: number }, zoom: number) => void;
  onNodeClick: (node: RenderedMapNode) => void;
  onMapClick: () => void;
}

const MAP_STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/bright';

export function MapCanvas({
  dishes,
  selectedSlug,
  userLocation,
  pendingPin = null,
  flyTarget,
  onBoundsChange,
  onNodeClick,
  onMapClick,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<
    Map<string, { marker: maplibregl.Marker; root: HTMLDivElement; node: RenderedMapNode }>
  >(new Map());
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const pendingMarkerRef = useRef<maplibregl.Marker | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [viewport, setViewport] = useState<{ bbox: BoundingBox; zoom: number } | null>(null);

  // Keep latest callbacks in refs to avoid tearing down map instance
  const onBoundsChangeRef = useRef(onBoundsChange);
  const onNodeClickRef = useRef(onNodeClick);
  const onMapClickRef = useRef(onMapClick);
  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
    onNodeClickRef.current = onNodeClick;
    onMapClickRef.current = onMapClick;
  }, [onBoundsChange, onNodeClick, onMapClick]);

  // Initialize MapLibre GL once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let cancelled = false;
    ensureMapLibreWorker();
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: FALLBACK_MINIMAL_STYLE,
      center: BENGALURU_CENTER,
      zoom: BENGALURU_ZOOM,
      minZoom: 4,
      maxZoom: 18,
      attributionControl: { compact: true },
      pitchWithRotate: false,
      dragRotate: false,
    });

    map.touchZoomRotate.disableRotation();
    mapRef.current = map;

    // Fetch & aggressively mute Positron vector tiles (zero ads/POIs)
    fetch(MAP_STYLE_URL)
      .then((res) => {
        if (!res.ok) throw new Error('Style fetch failed');
        return res.json();
      })
      .then((styleJson) => {
        if (cancelled) return;
        const muted = muteMapStyle(styleJson, 'editorial');
        map.setStyle(muted, { diff: false });
      })
      .catch(() => {
        // Keep FALLBACK_MINIMAL_STYLE gracefully
      });

    const emitViewport = (immediate = false) => {
      const fire = () => {
        const bounds = map.getBounds();
        const center = map.getCenter();
        const zoom = map.getZoom();

        // Add subtle 15% padding around viewport so small pans stay crisp
        const latSpan = bounds.getNorth() - bounds.getSouth();
        const lngSpan = bounds.getEast() - bounds.getWest();
        const bbox: BoundingBox = {
          minLat: bounds.getSouth() - latSpan * 0.15,
          maxLat: bounds.getNorth() + latSpan * 0.15,
          minLng: bounds.getWest() - lngSpan * 0.15,
          maxLng: bounds.getEast() + lngSpan * 0.15,
        };

        setViewport({ bbox, zoom });
        onBoundsChangeRef.current(bbox, { lat: center.lat, lng: center.lng }, zoom);
      };

      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (immediate) {
        fire();
      } else {
        debounceTimerRef.current = setTimeout(fire, 300);
      }
    };

    map.on('load', () => {
      if (cancelled) return;
      setMapReady(true);
      emitViewport(true);
    });

    map.on('moveend', () => emitViewport(false));
    map.on('zoomend', () => emitViewport(false));
    map.on('click', () => onMapClickRef.current());

    // Emit initial viewport quickly even while remote tiles load
    emitViewport(true);

    const markersAtMount = markersRef.current;
    return () => {
      cancelled = true;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      markersAtMount.forEach((entry) => entry.marker.remove());
      markersAtMount.clear();
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      pendingMarkerRef.current?.remove();
      pendingMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Fly to requested target (search select, Near Me, deep link, cluster expansion)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    map.flyTo({
      center: [flyTarget.lng, flyTarget.lat],
      zoom: flyTarget.zoom ?? Math.max(map.getZoom(), 14.5),
      duration: 650,
      essential: true,
    });
  }, [flyTarget]);

  // Render blue user location pulsing dot
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      const dot = document.createElement('div');
      dot.className = 'nomid-user-dot';
      dot.setAttribute('aria-label', 'Your location');
      userMarkerRef.current = new maplibregl.Marker({ element: dot, anchor: 'center' })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }
  }, [userLocation, mapReady]);

  // Render session-only translucent ghost pin right after submission
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    pendingMarkerRef.current?.remove();
    pendingMarkerRef.current = null;

    if (!pendingPin) return;

    const root = document.createElement('div');
    root.className = 'nomid-marker-root';

    const wrapper = document.createElement('div');
    wrapper.className = 'nomid-pin-wrapper';
    wrapper.setAttribute('data-pending', 'true');
    wrapper.setAttribute('data-show-label', 'true');
    wrapper.setAttribute('data-animate', 'true');

    const frame = document.createElement('div');
    frame.className = 'nomid-pin-frame';
    frame.style.width = '54px';
    frame.style.height = '54px';

    const circle = document.createElement('div');
    circle.className = 'nomid-pin-circle';
    circle.style.width = '54px';
    circle.style.height = '54px';

    const img = document.createElement('img');
    img.src = pendingPin.previewUrl;
    img.alt = pendingPin.dish_name;
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    circle.appendChild(img);
    frame.appendChild(circle);

    const badge = document.createElement('span');
    badge.className = 'nomid-pin-badge';
    badge.style.background = 'var(--color-accent)';
    badge.style.fontSize = '9px';
    badge.textContent = 'NEW';
    frame.appendChild(badge);

    wrapper.appendChild(frame);

    const tail = document.createElement('span');
    tail.className = 'nomid-pin-tail';
    wrapper.appendChild(tail);

    const label = document.createElement('span');
    label.className = 'nomid-pin-label';
    label.textContent = `Pending · ${pendingPin.dish_name}`;
    wrapper.appendChild(label);

    root.appendChild(wrapper);
    pendingMarkerRef.current = new maplibregl.Marker({ element: root, anchor: 'bottom' })
      .setLngLat([pendingPin.lng, pendingPin.lat])
      .addTo(map);
  }, [pendingPin, mapReady]);

  // Diff markers in place so unchanged pins never tear down, reload images, or flash
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !viewport) return;

    const nodes = computeMapNodes(dishes, viewport.bbox, viewport.zoom);
    const showAllLabels = viewport.zoom >= 13.6;
    const activeIds = new Set<string>();
    let stagger = 0;

    for (const node of nodes) {
      activeIds.add(node.id);
      const isSelected = Boolean(
        selectedSlug && node.dishes.some((d) => d.slug === selectedSlug)
      );
      const showLabel = showAllLabels || node.kind !== 'single' || isSelected;
      const existing = markersRef.current.get(node.id);

      if (existing) {
        // Update node payload, selection state, label visibility, and coords cleanly
        existing.node = node;
        const selectedVal = isSelected ? 'true' : 'false';
        const showLabelVal = showLabel ? 'true' : 'false';
        const btn = existing.root.querySelector('.nomid-pin-wrapper');
        if (existing.root.getAttribute('data-selected') !== selectedVal) {
          existing.root.setAttribute('data-selected', selectedVal);
          btn?.setAttribute('data-selected', selectedVal);
        }
        if (btn && btn.getAttribute('data-show-label') !== showLabelVal) {
          btn.setAttribute('data-show-label', showLabelVal);
        }
        const curPos = existing.marker.getLngLat();
        if (
          Math.abs(curPos.lng - node.lng) > 1e-6 ||
          Math.abs(curPos.lat - node.lat) > 1e-6
        ) {
          existing.marker.setLngLat([node.lng, node.lat]);
        }
        continue;
      }

      const root = createDishPinElement(
        node,
        isSelected,
        () => {
          const latest = markersRef.current.get(node.id)?.node ?? node;
          if (latest.kind === 'cluster' && latest.expansionZoom && map.getZoom() < 14.2) {
            map.flyTo({
              center: [latest.lng, latest.lat],
              zoom: latest.expansionZoom,
              duration: 500,
              curve: 1.35,
            });
            return;
          }
          onNodeClickRef.current(latest);
        },
        { animate: true, staggerIndex: stagger++, showLabel }
      );

      const marker = new maplibregl.Marker({ element: root, anchor: 'bottom' })
        .setLngLat([node.lng, node.lat])
        .addTo(map);

      markersRef.current.set(node.id, { marker, root, node });
    }

    // Remove only markers that exited the current viewport/cluster set
    for (const [id, entry] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        entry.marker.remove();
        markersRef.current.delete(id);
      }
    }
  }, [dishes, viewport, selectedSlug]);

  return (
    <div className="relative h-full w-full bg-[var(--color-surface)]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Dish discovery map"
      />
    </div>
  );
}
