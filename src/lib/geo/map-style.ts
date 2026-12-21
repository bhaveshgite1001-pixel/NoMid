import type { StyleSpecification } from 'maplibre-gl';

/**
 * Fallback style if remote vector tiles are slow/unreachable.
 */
export const FALLBACK_MINIMAL_STYLE: StyleSpecification = {
  version: 8,
  name: 'NoMid Fallback Surface',
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#F4F4F1',
      },
    },
  ],
};

/**
 * Polishes OpenFreeMap Bright into a familiar, crisp Google Maps–like street map:
 * - Keeps full street hierarchy, road casings, road names, subtle buildings, parks,
 *   lakes, neighborhoods, and Metro/transit stations so users orient effortlessly.
 * - Hides competing shop/restaurant POI icons (`poi_r20`, `poi_r7`, `poi_r1`) so
 *   NoMid's circular dish photo pins remain the sole food focal points.
 */
export function muteMapStyle(
  style: StyleSpecification,
  mode: 'editorial' | 'picker' = 'editorial'
): StyleSpecification {
  if (!style || !Array.isArray(style.layers)) return style;

  const isEditorial = mode === 'editorial';

  // Hide only competing third-party shop/restaurant POI icons on the main map
  const HIDDEN_LAYERS = isEditorial
    ? new Set(['poi_r20', 'poi_r7', 'poi_r1', 'road_oneway', 'road_oneway_opposite'])
    : new Set(['poi_r20', 'poi_r7', 'poi_r1']);

  const layers = style.layers
    .filter((layer) => !HIDDEN_LAYERS.has(layer.id))
    .map((layer) => {
      const cloned = { ...layer } as Record<string, unknown>;
      const id = layer.id;

      // Ground matching Minimal Design System surface (#F4F4F1)
      if (id === 'background') {
        cloned.paint = { 'background-color': '#F4F4F1' };
        return cloned as typeof layer;
      }

      // Softer Google-style parks (~20% dialed-back saturation so food greens pop)
      if (id === 'park' || id === 'landcover-grass-park' || id === 'landcover-grass' || id === 'landcover-wood') {
        cloned.paint = {
          ...(layer.paint ?? {}),
          'fill-color': id === 'landcover-wood' ? '#D3E3CC' : '#DCE9D6',
        };
        return cloned as typeof layer;
      }

      // Softer sky-blue lakes
      if (id === 'water' || id === 'water-intermittent') {
        cloned.paint = {
          ...(layer.paint ?? {}),
          'fill-color': '#C7E0EC',
        };
        return cloned as typeof layer;
      }

      // Subtle architectural footprints (never harsh)
      if (id === 'building' || id === 'building-top') {
        cloned.paint = {
          ...(layer.paint ?? {}),
          'fill-color': id === 'building-top' ? '#E8E8E3' : '#DFDFD9',
          'fill-opacity': isEditorial ? 0.72 : 0.85,
        };
        return cloned as typeof layer;
      }

      // Google Maps–like road hierarchy with gentler motorway saturation
      if (id === 'highway-motorway' || id === 'highway-trunk') {
        cloned.paint = {
          ...(layer.paint ?? {}),
          'line-color': id === 'highway-motorway' ? '#F7DF9C' : '#FBE9B3',
        };
        return cloned as typeof layer;
      }

      if (id === 'highway-motorway-casing' || id === 'highway-trunk-casing') {
        cloned.paint = {
          ...(layer.paint ?? {}),
          'line-color': '#E6CA84',
        };
        return cloned as typeof layer;
      }

      if (
        id === 'highway-primary' ||
        id === 'highway-secondary-tertiary' ||
        id === 'highway-minor' ||
        id === 'highway-link' ||
        id === 'highway-motorway-link'
      ) {
        cloned.paint = {
          ...(layer.paint ?? {}),
          'line-color': '#FFFFFF',
        };
        return cloned as typeof layer;
      }

      if (
        id === 'highway-primary-casing' ||
        id === 'highway-secondary-tertiary-casing' ||
        id === 'highway-minor-casing' ||
        id === 'highway-link-casing' ||
        id === 'highway-motorway-link-casing'
      ) {
        cloned.paint = {
          ...(layer.paint ?? {}),
          'line-color': '#D6D6D0',
        };
        return cloned as typeof layer;
      }

      // Crisp readable labels with WCAG-friendly contrast & clean white halos
      if (layer.type === 'symbol') {
        const isRoadLabel = id.startsWith('highway-name');
        const isCity = id === 'label_city' || id === 'label_city_capital';
        if (isRoadLabel) {
          cloned.paint = {
            ...(layer.paint ?? {}),
            'text-color': '#62625A',
            'text-halo-color': '#FFFFFF',
            'text-halo-width': 1.6,
          };
          return cloned as typeof layer;
        }
        if (isCity || id === 'label_town' || id === 'label_village' || id === 'label_other') {
          cloned.paint = {
            ...(layer.paint ?? {}),
            'text-color': isCity ? '#22221E' : '#4B4B45',
            'text-halo-color': '#FFFFFF',
            'text-halo-width': 2,
          };
          return cloned as typeof layer;
        }
      }

      return cloned as typeof layer;
    });

  return {
    ...style,
    layers,
  };
}
