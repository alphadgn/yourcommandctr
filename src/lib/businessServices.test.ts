import { describe, expect, it } from "vitest";
import { businessServices, normalizeBusinessType, registrationBusinessTypes } from "./businessServices";
import { filterBusinesses } from "./businessSearch";

describe("non-duplicated business services", () => {
  it("adds each missing service exactly once", () => {
    for (const key of ["body_repair", "locksmith", "glass_repair", "tires", "local_auction", "auto_transport"]) {
      expect(registrationBusinessTypes.filter((entry) => entry.value === key)).toHaveLength(1);
      expect(normalizeBusinessType(key)).toBe(key);
    }
    expect(new Set(businessServices.map((service) => service.key)).size).toBe(businessServices.length);
  });
  it("reuses existing categories for overlapping services", () => {
    expect(normalizeBusinessType("dealership")).toBe("dealer");
    expect(normalizeBusinessType("dealer")).toBe("dealer");
    expect(normalizeBusinessType("repair_shop")).toBe("repair");
    expect(normalizeBusinessType("title_company")).toBe("title_service");
    expect(normalizeBusinessType("parts_store")).toBe("auto_parts_new");
    expect(registrationBusinessTypes.some((entry) => entry.value === ("mechanical_repair" as string))).toBe(false);
  });
  it.each([ ["repair", "mechanical repairs"], ["broker", "auto broker"], ["dealer", "dealership"], ["locksmith", "lockouts"], ["local_auction", "local auctions"], ["auto_transport", "vehicle shipping"] ])("searches %s by its service name", (type, query) => {
    const row = { name: "Test Business", type, street_address: null, city: null, state: null, zip_code: null };
    expect(filterBusinesses([row], query)).toEqual([row]);
  });
});