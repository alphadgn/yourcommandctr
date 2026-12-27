import { describe, expect, it } from "vitest";
import { businessServices } from "./businessServices";
import { distanceMiles, withinDiscoverRadius } from "./discoverRadius";

const origin = { lat: 33.749, lng: -84.388 };
const row = (type: string, lat: number | null = origin.lat, lng: number | null = origin.lng) => ({
  name: "Business", type, street_address: null, city: null, state: null, zip_code: null,
  location_lat: lat, location_lng: lng, location_source: "address_lookup",
});
describe("Discover radius applies to every service", () => {
  it.each(businessServices.map(s => s.key))("filters %s inside and outside 50 miles", type => {
    expect(withinDiscoverRadius(row(type, 34.0), origin, 50)).toBe(true);
    expect(withinDiscoverRadius(row(type, 36.0), origin, 50)).toBe(false);
  });
  it("includes the boundary and excludes points just outside", () => {
    const point = row("auto_parts_new", 34.0);
    const distance = distanceMiles(origin, [34.0, origin.lng]);
    expect(withinDiscoverRadius(point, origin, distance)).toBe(true);
    expect(withinDiscoverRadius(point, origin, distance - 0.001)).toBe(false);
  });
  it("does not show unknown distances or missing user location as nearby", () => {
    expect(withinDiscoverRadius(row("insurance_provider", null, null), origin, 50)).toBe(false);
    expect(withinDiscoverRadius(row("auto_parts_used"), null, 50)).toBe(false);
    expect(withinDiscoverRadius(row("repair", 100), origin, 50)).toBe(false);
  });
});