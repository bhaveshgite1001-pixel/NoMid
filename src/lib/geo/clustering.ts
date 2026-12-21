import Supercluster from 'supercluster';
import type { BoundingBox, DishPinDTO } from '@/types/dish';

export interface DishGroup {
  key: string;
  lat: number;
  lng: number;
  dishes: DishPinDTO[];
  representative: DishPinDTO;
}

export interface RenderedMapNode {
  id: string;
  kind: 'single' | 'stack' | 'cluster';
  lat: number;
  lng: number;
  count: number;
  representative: DishPinDTO;
  dishes: DishPinDTO[];
  expansionZoom?: number;
}

const EARTH_RADIUS_M = 6371000;

export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Merges dishes that share identical or nearly identical coordinates (< thresholdMeters, default 15m)
 * such as multiple stalls on VV Puram Food Street or two iconic items at one shop.
 */
export function groupColocatedDishes(
  dishes: DishPinDTO[],
  thresholdMeters = 15
): DishGroup[] {
  const groups: DishGroup[] = [];

  for (const dish of dishes) {
    let matched: DishGroup | null = null;
    for (const group of groups) {
      if (distanceMeters(group.lat, group.lng, dish.lat, dish.lng) <= thresholdMeters) {
        matched = group;
        break;
      }
    }

    if (matched) {
      matched.dishes.push(dish);
      // Keep average center for stability
      const len = matched.dishes.length;
      matched.lat = (matched.lat * (len - 1) + dish.lat) / len;
      matched.lng = (matched.lng * (len - 1) + dish.lng) / len;
    } else {
      groups.push({
        key: `group:${dish.id}`,
        lat: dish.lat,
        lng: dish.lng,
        dishes: [dish],
        representative: dish,
      });
    }
  }

  return groups;
}

/**
 * Builds map nodes using co-location grouping first, then Supercluster at lower zoom levels.
 * Always preserves stacked groups even at max zoom so tapping opens the swipeable carousel.
 */
export function computeMapNodes(
  dishes: DishPinDTO[],
  bbox: BoundingBox,
  zoom: number
): RenderedMapNode[] {
  if (dishes.length === 0) return [];

  const groups = groupColocatedDishes(dishes, 15);
  const roundedZoom = Math.max(0, Math.min(20, Math.round(zoom)));

  // At high zoom (street level), render singles & co-located stacks directly
  if (roundedZoom >= 14) {
    return groups
      .filter(
        (g) =>
          g.lat >= bbox.minLat - 0.01 &&
          g.lat <= bbox.maxLat + 0.01 &&
          g.lng >= bbox.minLng - 0.01 &&
          g.lng <= bbox.maxLng + 0.01
      )
      .map((g) => ({
        id: g.key,
        kind: g.dishes.length > 1 ? 'stack' : 'single',
        lat: g.lat,
        lng: g.lng,
        count: g.dishes.length,
        representative: g.representative,
        dishes: g.dishes,
      }));
  }

  type GroupProps = {
    groupKey: string;
    dishes: DishPinDTO[];
    representative: DishPinDTO;
    dishCount: number;
  };

  const clusterer = new Supercluster<GroupProps, { dishCount: number }>({
    radius: 46,
    maxZoom: 14,
    minPoints: 2,
    map: (props) => ({ dishCount: props.dishCount }),
    reduce: (acc, props) => {
      acc.dishCount += props.dishCount;
    },
  });

  const features: Array<GeoJSON.Feature<GeoJSON.Point, GroupProps>> = groups.map((g) => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [g.lng, g.lat],
    },
    properties: {
      groupKey: g.key,
      dishes: g.dishes,
      representative: g.representative,
      dishCount: g.dishes.length,
    },
  }));

  clusterer.load(features);

  const rawClusters = clusterer.getClusters(
    [bbox.minLng, bbox.minLat, bbox.maxLng, bbox.maxLat],
    roundedZoom
  );

  return rawClusters.map((feat) => {
    const [lng, lat] = feat.geometry.coordinates;
    const props = feat.properties as GroupProps & {
      cluster?: boolean;
      cluster_id?: number;
      point_count?: number;
      dishCount?: number;
    };

    if (props.cluster && typeof props.cluster_id === 'number') {
      const leaves = clusterer.getLeaves(props.cluster_id, 50);
      const mergedDishes = leaves.flatMap((leaf) => leaf.properties.dishes);
      const totalCount = props.dishCount ?? mergedDishes.length;
      const representative = mergedDishes[0];
      let expansionZoom: number | undefined;
      try {
        expansionZoom = Math.min(17, clusterer.getClusterExpansionZoom(props.cluster_id));
      } catch {
        expansionZoom = Math.min(17, roundedZoom + 2);
      }

      return {
        id: `cluster:${props.cluster_id}`,
        kind: 'cluster',
        lat,
        lng,
        count: totalCount,
        representative,
        dishes: mergedDishes,
        expansionZoom,
      };
    }

    return {
      id: props.groupKey,
      kind: props.dishes.length > 1 ? 'stack' : 'single',
      lat,
      lng,
      count: props.dishes.length,
      representative: props.representative,
      dishes: props.dishes,
    };
  });
}
