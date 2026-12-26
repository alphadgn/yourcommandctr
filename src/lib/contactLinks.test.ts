import { describe, expect, it } from "vitest";
import { formatDirectionsHref } from "./contactLinks";

describe("business directions", () => {
  it("uses the full address as the directions destination", () => {
    const url = new URL(formatDirectionsHref("  123 Main St, Atlanta, GA 30301  "));
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
    expect(url.searchParams.get("destination")).toBe("123 Main St, Atlanta, GA 30301");
    expect(url.searchParams.get("api")).toBe("1");
  });
  it("keeps special characters inside the destination rather than adding parameters", () => {
    const url = new URL(formatDirectionsHref("5 A&B St #2?next=elsewhere"));
    expect(url.searchParams.get("destination")).toBe("5 A&B St #2?next=elsewhere");
    expect([...url.searchParams.keys()]).toEqual(["api", "destination"]);
  });
});