// Which listings may be pinned, and how pins that would sit on top of each other are grouped.

export type ListingLocation = {
  name: string;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  location_lat: number | null;
  location_lng: number | null;
  location_source?: string | null;
  type?: string;
};

const confirmedSources = new Set(["address_lookup", "admin_verified"]);
// The imported chain-store and insurer listings. The owner chose to show their stored points without verification.
const importedTypes = new Set(["auto_parts_new", "auto_parts_used", "insurance_provider"]);

export const isValidCoordinate = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** A point that has been confirmed for the address. */
export const verifiedPosition = (listing: ListingLocation): [number, number] | null => {
  const { location_lat: lat, location_lng: lng, location_source: source } = listing;
  if (!source || !confirmedSources.has(source) || lat === null || lng === null) return null;
  return isValidCoordinate(lat, lng) ? [lat, lng] : null;
};

/** Where a listing is pinned. Imported categories use their stored point; all others need a confirmed one. */
export const mapPosition = (listing: ListingLocation): [number, number] | null => {
  const { location_lat: lat, location_lng: lng, type } = listing;
  if (!type || !importedTypes.has(type)) return verifiedPosition(listing);
  return lat !== null && lng !== null && isValidCoordinate(lat, lng) ? [lat, lng] : null;
};

/** Customers see only listings that are switched on and can be pinned; administrators see every listing. */
export const isShownToCustomers = (listing: ListingLocation & { visible_on_map: boolean }) =>
  listing.visible_on_map && mapPosition(listing) !== null;

export const formatListingAddress = (listing: ListingLocation) => {
  const parts = [listing.street_address, listing.city, listing.state, listing.zip_code].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
};

/** Names a branch, so that two stores of one chain can be told apart. */
export const branchLabel = (listing: ListingLocation) => {
  const place = listing.street_address || listing.city;
  return place ? `${listing.name} · ${place}` : listing.name;
};

type Point = { x: number; y: number };

/** Groups screen points that are close enough for one marker to cover another. */
export const groupOverlapping = <T extends Point>(points: T[], distance: number): T[][] => {
  const groups: T[][] = [];
  for (const point of points) {
    const group = groups.find((g) => {
      const first = g[0];
      return first !== undefined && Math.hypot(first.x - point.x, first.y - point.y) < distance;
    });
    if (group) group.push(point);
    else groups.push([point]);
  }
  return groups;
};

/** Returns the indexes of labels that can stay visible without covering an earlier one. */
export const nonOverlappingLabels = (labels: (Point & { text: string })[]): Set<number> => {
  const placed: { left: number; right: number; y: number }[] = [];
  const visible = new Set<number>();
  labels.forEach((label, index) => {
    const half = (label.text.length * 6 + 16) / 2;
    const box = { left: label.x - half, right: label.x + half, y: label.y };
    if (placed.some((p) => box.left < p.right && box.right > p.left && Math.abs(box.y - p.y) < 22)) return;
    placed.push(box);
    visible.add(index);
  });
  return visible;
};

/** Reads "lat, lng" as copied from a map. */
export const parseCoordinates = (value: string): [number, number] | null => {
  const match = value.trim().match(/^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return isValidCoordinate(lat, lng) ? [lat, lng] : null;
};
