export interface GeoMatch {
  lat: number;
  lng: number;
  label: string;
  zoom: number;
}

export const BENGALURU_PINCODES: Record<string, GeoMatch> = {
  '560001': { lat: 12.9756, lng: 77.6066, label: 'MG Road / Brigade Road, Bengaluru', zoom: 14.5 },
  '560002': { lat: 12.9634, lng: 77.5754, label: 'KR Market / Avenue Road, Bengaluru', zoom: 14.5 },
  '560003': { lat: 13.0031, lng: 77.5699, label: 'Malleswaram, Bengaluru', zoom: 14.5 },
  '560004': { lat: 12.9451, lng: 77.5738, label: 'Basavanagudi / VV Puram, Bengaluru', zoom: 14.8 },
  '560005': { lat: 12.9974, lng: 77.6149, label: 'Frazer Town, Bengaluru', zoom: 14.5 },
  '560008': { lat: 12.9814, lng: 77.6248, label: 'Ulsoor, Bengaluru', zoom: 14.5 },
  '560009': { lat: 12.9776, lng: 77.5724, label: 'Majestic / Gandhinagar, Bengaluru', zoom: 14.5 },
  '560010': { lat: 12.9912, lng: 77.5548, label: 'Rajajinagar, Bengaluru', zoom: 14.2 },
  '560011': { lat: 12.9296, lng: 77.5838, label: 'Jayanagar, Bengaluru', zoom: 14.3 },
  '560018': { lat: 12.9539, lng: 77.5681, label: 'Chamrajpet, Bengaluru', zoom: 14.5 },
  '560025': { lat: 12.9662, lng: 77.6012, label: 'Richmond Town, Bengaluru', zoom: 14.5 },
  '560027': { lat: 12.9522, lng: 77.5961, label: 'Wilson Garden / Shantinagar, Bengaluru', zoom: 14.5 },
  '560034': { lat: 12.9348, lng: 77.6264, label: 'Koramangala, Bengaluru', zoom: 14.3 },
  '560038': { lat: 12.9718, lng: 77.6412, label: 'Indiranagar, Bengaluru', zoom: 14.5 },
  '560041': { lat: 12.9222, lng: 77.5844, label: 'Jayanagar 4th/9th Block, Bengaluru', zoom: 14.5 },
  '560051': { lat: 12.9854, lng: 77.6041, label: 'Shivajinagar, Bengaluru', zoom: 14.6 },
  '560066': { lat: 12.9698, lng: 77.7499, label: 'Whitefield, Bengaluru', zoom: 13.8 },
  '560071': { lat: 12.9609, lng: 77.6387, label: 'Domlur, Bengaluru', zoom: 14.5 },
  '560078': { lat: 12.9079, lng: 77.5855, label: 'JP Nagar, Bengaluru', zoom: 14.0 },
  '560095': { lat: 12.9352, lng: 77.6245, label: 'Koramangala 5th/6th Block, Bengaluru', zoom: 14.6 },
  '560102': { lat: 12.9121, lng: 77.6445, label: 'HSR Layout, Bengaluru', zoom: 14.2 },
};

const BENGALURU_AREAS: Array<{ aliases: string[]; match: GeoMatch }> = [
  { aliases: ['malleswaram', 'malleshwaram'], match: BENGALURU_PINCODES['560003'] },
  { aliases: ['vv puram', 'v v puram', 'thindi beedi', 'food street'], match: { lat: 12.9488, lng: 77.5754, label: 'VV Puram Food Street, Bengaluru', zoom: 15.5 } },
  { aliases: ['basavanagudi', 'gandhi bazaar', 'gandhibazaar'], match: BENGALURU_PINCODES['560004'] },
  { aliases: ['jayanagar'], match: BENGALURU_PINCODES['560011'] },
  { aliases: ['indiranagar', '12th main'], match: BENGALURU_PINCODES['560038'] },
  { aliases: ['koramangala'], match: BENGALURU_PINCODES['560034'] },
  { aliases: ['shivajinagar', 'shivaji nagar'], match: BENGALURU_PINCODES['560051'] },
  { aliases: ['frazer town', 'mosque road', 'pulikeshinagar'], match: BENGALURU_PINCODES['560005'] },
  { aliases: ['ulsoor', 'halasuru'], match: BENGALURU_PINCODES['560008'] },
  { aliases: ['rajajinagar', 'rajaji nagar'], match: BENGALURU_PINCODES['560010'] },
  { aliases: ['chamrajpet', 'chamarajpet'], match: BENGALURU_PINCODES['560018'] },
  { aliases: ['wilson garden', 'shantinagar'], match: BENGALURU_PINCODES['560027'] },
  { aliases: ['majestic', 'gandhinagar'], match: BENGALURU_PINCODES['560009'] },
  { aliases: ['brigade road', 'mg road', 'church street'], match: BENGALURU_PINCODES['560001'] },
  { aliases: ['hsr', 'hsr layout'], match: BENGALURU_PINCODES['560102'] },
  { aliases: ['jp nagar', 'j p nagar'], match: BENGALURU_PINCODES['560078'] },
  { aliases: ['whitefield', 'brookefield'], match: { lat: 12.9653, lng: 77.7178, label: 'Whitefield / Brookefield, Bengaluru', zoom: 13.8 } },
  { aliases: ['domlur'], match: BENGALURU_PINCODES['560071'] },
  { aliases: ['bengaluru', 'bangalore'], match: { lat: 12.9585, lng: 77.5935, label: 'Bengaluru', zoom: 12.6 } },
];

export function isIndianPincode(query: string): boolean {
  return /^[1-9]\d{5}$/.test(query.trim());
}

/**
 * Instant local lookup for Bengaluru pincodes and popular neighborhoods.
 * Returns null if not in the local table (caller can fall back to Nominatim).
 */
export function lookupLocalGeo(rawQuery: string): GeoMatch | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  if (BENGALURU_PINCODES[q]) {
    return BENGALURU_PINCODES[q];
  }

  for (const entry of BENGALURU_AREAS) {
    if (entry.aliases.some((alias) => alias === q || q.includes(alias))) {
      return entry.match;
    }
  }

  return null;
}
