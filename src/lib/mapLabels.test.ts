import { describe, expect, it } from "vitest";
import L from "leaflet";
import { textLabel } from "./mapLabels";

describe("map listing labels", () => {
  it("shows a listing name as text and never builds elements from it", () => {
    const name = '<img src=x onerror="alert(1)">Shop';
    const tooltip = L.tooltip().setContent(textLabel(name));
    const content = tooltip.getContent() as HTMLElement;

    expect(content.textContent).toBe(name);
    expect(content.querySelector("img")).toBeNull();
  });
});
