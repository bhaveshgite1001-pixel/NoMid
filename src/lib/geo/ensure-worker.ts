import * as maplibregl from 'maplibre-gl';

let configured = false;

/**
 * Configures MapLibre GL JS v6's module worker URL explicitly.
 * Next.js Turbopack bundles maplibre-gl into /_next/static/chunks/*, breaking
 * MapLibre's default relative `new URL('./maplibre-gl-worker.mjs', import.meta.url)` lookup.
 */
export function ensureMapLibreWorker(): void {
  if (configured || typeof window === 'undefined') return;
  const workerUrl = `${window.location.origin}/maplibre/maplibre-gl-worker.js`;
  maplibregl.setWorkerUrl(workerUrl);
  configured = true;
}
