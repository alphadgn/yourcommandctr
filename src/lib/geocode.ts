// One address lookup, made only when a person saves an address. Never loop this over listings.
import { isValidCoordinate } from "@/lib/mapPins";

const GEOCODE_URL = "https://nominatim.openstreetmap.org/search";

export type Address = { street_address: string; city: string; state: string; zip_code: string };

export type LookupResult = {
  lat: string;
  lon: string;
  address?: { house_number?: string; postcode?: string };
};

/**
 * Accepts a result only when it is the building with the typed house number. A road, town
 * or postcode match would pin the business somewhere it is not.
 */
export const matchedPosition = (address: Address, result: LookupResult | undefined): [number, number] | null => {
  const typedNumber = address.street_address.trim().match(/^(\d+[a-z]?)\b/i)?.[1];
  const foundNumber = result?.address?.house_number;
  if (!typedNumber || !foundNumber || typedNumber.toLowerCase() !== foundNumber.toLowerCase()) return null;

  const typedZip = address.zip_code.trim().slice(0, 5);
  const foundZip = result.address?.postcode?.slice(0, 5);
  if (typedZip && foundZip && typedZip !== foundZip) return null;

  const lat = Number(result.lat);
  const lng = Number(result.lon);
  return isValidCoordinate(lat, lng) ? [lat, lng] : null;
};

export const lookupAddress = async (address: Address): Promise<[number, number] | null> => {
  const street = address.street_address.trim();
  if (!street || (!address.city.trim() && !address.zip_code.trim())) return null;
  const params = new URLSearchParams({ format: "jsonv2", addressdetails: "1", limit: "1", street });
  if (address.city.trim()) params.set("city", address.city.trim());
  if (address.state.trim()) params.set("state", address.state.trim());
  if (address.zip_code.trim()) params.set("postalcode", address.zip_code.trim());
  try {
    const response = await fetch(`${GEOCODE_URL}?${params}`);
    if (!response.ok) return null;
    const results = (await response.json()) as LookupResult[];
    return matchedPosition(address, results[0]);
  } catch {
    return null;
  }
};
