import { mapPosition, type ListingLocation } from "./mapPins";

export type SearchLocation = { lat: number; lng: number };
export const distanceMiles = (from: SearchLocation, to: [number, number]) => {
  const radians = Math.PI / 180;
  const a = Math.sin((to[0] - from.lat) * radians / 2) ** 2
    + Math.cos(from.lat * radians) * Math.cos(to[0] * radians)
    * Math.sin((to[1] - from.lng) * radians / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
};

// Unknown distances cannot be represented as results within the chosen radius.
export const withinDiscoverRadius = (listing: ListingLocation, location: SearchLocation | null, radius: number) => {
  const point = mapPosition(listing);
  return !!location && !!point && distanceMiles(location, point) <= radius;
};