export type DietaryType = 'veg' | 'egg' | 'non_veg';

export type ModerationStatus = 'pending' | 'approved' | 'rejected' | 'archived';

export type ReportReason = 'closed' | 'wrong_location' | 'wrong_timing';

export type AnalyticsEventType =
  | 'directions_click'
  | 'share_click'
  | 'sheet_open'
  | 'near_me_click';

export interface DishPinDTO {
  id: string;
  slug: string;
  dish_name: string;
  place_name: string;
  area: string;
  city: string;
  lat: number;
  lng: number;
  thumb_url: string;
  blurhash: string | null;
  dietary: DietaryType;
}

export interface DishDetailDTO extends DishPinDTO {
  description: string;
  best_time: string | null;
  photo_url: string;
  og_image_url: string | null;
  credit_handle: string | null;
  created_at: string;
  same_place_dishes?: DishPinDTO[];
}

export interface BoundingBox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}
