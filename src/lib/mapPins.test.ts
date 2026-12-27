import { describe, expect, it } from "vitest";
import { branchLabel, groupOverlapping, isShownToCustomers, mapPosition, nonOverlappingLabels, parseCoordinates, verifiedPosition } from "./mapPins";
import { matchedPosition } from "./geocode";

const store = { name: "Pull-A-Part", street_address: "1 A St", city: "Town", state: "GA", zip_code: "30000", location_lat: 33.1, location_lng: -84.1 };

describe("map pins", () => {
  it("never pins coordinates that were not confirmed", () => {
    expect(verifiedPosition(store)).toBeNull();
    expect(verifiedPosition({ ...store, location_source: null })).toBeNull();
    expect(verifiedPosition({ ...store, location_source: "admin_verified" })).toEqual([33.1, -84.1]);
  });

  it("hides a listing from customers until it is verified", () => {
    expect(isShownToCustomers({ ...store, visible_on_map: true })).toBe(false);
    expect(isShownToCustomers({ ...store, visible_on_map: true, location_source: "admin_verified" })).toBe(true);
    expect(isShownToCustomers({ ...store, visible_on_map: false, location_source: "admin_verified" })).toBe(false);
  });

  it("shows imported parts and insurance listings at their stored point without verification", () => {
    for (const type of ["auto_parts_new", "auto_parts_used", "insurance_provider"]) {
      const listing = { ...store, type, visible_on_map: true, location_source: null };
      expect(mapPosition(listing)).toEqual([33.1, -84.1]);
      expect(isShownToCustomers(listing)).toBe(true);
      expect(isShownToCustomers({ ...listing, visible_on_map: false })).toBe(false);
      expect(isShownToCustomers({ ...listing, location_lat: null })).toBe(false);
      expect(isShownToCustomers({ ...listing, location_lat: 0, location_lng: 0 })).toBe(false);
    }
  });

  it("still requires verification for every other category", () => {
    for (const type of ["repair", "tow", "title_service", "dealer", "parts_store"]) {
      expect(isShownToCustomers({ ...store, type, visible_on_map: true })).toBe(false);
      expect(isShownToCustomers({ ...store, type, visible_on_map: true, location_source: "admin_verified" })).toBe(true);
    }
  });

  it("does not move coincident pins, it groups them", () => {
    const points = [{ x: 10, y: 10, id: "a" }, { x: 10, y: 10, id: "b" }, { x: 200, y: 10, id: "c" }];
    const groups = groupOverlapping(points, 14);
    expect(groups.map((g) => g.map((p) => p.id))).toEqual([["a", "b"], ["c"]]);
    expect(groups.flat()).toEqual(points);
  });

  it("hides a label that would cover another and names the branch", () => {
    const label = branchLabel(store);
    expect(label).toBe("Pull-A-Part · 1 A St");
    expect([...nonOverlappingLabels([{ x: 0, y: 0, text: label }, { x: 20, y: 0, text: label }, { x: 0, y: 100, text: label }])]).toEqual([0, 2]);
  });

  it("reads coordinates pasted by an administrator", () => {
    expect(parseCoordinates("33.6026367, -84.5447113")).toEqual([33.6026367, -84.5447113]);
    expect(parseCoordinates("0, 0")).toBeNull();
    expect(parseCoordinates("133, 10")).toBeNull();
    expect(parseCoordinates("Atlanta")).toBeNull();
  });
});

describe("address lookup", () => {
  const address = { street_address: "5022 memorial dr", city: "Stone Mountain", state: "", zip_code: "30083" };

  it("rejects a road or town match", () => {
    expect(matchedPosition(address, { lat: "33.81", lon: "-84.17", address: { postcode: "30083" } })).toBeNull();
  });

  it("accepts only the same house number and postcode", () => {
    const hit = { lat: "33.81", lon: "-84.17", address: { house_number: "5022", postcode: "30083" } };
    expect(matchedPosition(address, hit)).toEqual([33.81, -84.17]);
    expect(matchedPosition(address, { ...hit, address: { house_number: "5020", postcode: "30083" } })).toBeNull();
    expect(matchedPosition(address, { ...hit, address: { house_number: "5022", postcode: "80083" } })).toBeNull();
  });
});
