import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatDirectionsHref, formatPhoneHref, openExternalProtocol } from "@/lib/contactLinks";
import { branchLabel, formatListingAddress, groupOverlapping, mapPosition, nonOverlappingLabels, type ListingLocation } from "@/lib/mapPins";
import type { SearchLocation } from "@/lib/discoverRadius";
import { textLabel } from "@/lib/mapLabels";

export type MapListing = ListingLocation & {
  id: string;
  phone: string | null;
  subscription_active: boolean;
};

type Props<T extends MapListing> = {
  listings: T[];
  color: (listing: T) => string;
  typeLabel: (listing: T) => string;
  searchLocation?: SearchLocation | null;
  searchRadius?: number;
};

// Standard OpenStreetMap tiles: interactive viewing only, with credit, under the browser's own cache.
// Never prefetch or bulk download these. https://operations.osmfoundation.org/policies/tiles/
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, style?: Partial<CSSStyleDeclaration>) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  Object.assign(node.style, style);
  return node;
};

const ServiceMap = <T extends MapListing>({ listings, color, typeLabel, searchLocation, searchRadius = 100 }: Props<T>) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const describe = useRef({ color, typeLabel });
  describe.current = { color, typeLabel };
  const [tileProblem, setTileProblem] = useState<"none" | "partial" | "all">("none");

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, { center: [39.8283, -98.5795], zoom: 4, zoomControl: false });
    const tiles = L.tileLayer(TILE_URL, {
      attribution: ATTRIBUTION,
      maxZoom: 19,
      referrerPolicy: "strict-origin-when-cross-origin",
      className: "dark-tiles",
    });
    let loaded = 0;
    let failed = 0;
    tiles.on("loading", () => { loaded = 0; failed = 0; });
    tiles.on("tileload", () => { loaded += 1; });
    tiles.on("tileerror", () => { failed += 1; if (loaded === 0) setTileProblem("all"); });
    tiles.on("load", () => setTileProblem(failed === 0 ? "none" : loaded === 0 ? "all" : "partial"));
    tiles.addTo(map);
    L.control.zoom({ position: "topright" }).addTo(map);
    tilesRef.current = tiles;
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    const pinned = listings.flatMap((listing) => {
      const position = mapPosition(listing);
      return position ? [{ listing, position }] : [];
    });

    const details = (listing: T) => {
      const box = element("div");
      box.appendChild(element("strong", listing.name));
      box.appendChild(element("div", describe.current.typeLabel(listing), { fontSize: "12px" }));
      const address = formatListingAddress(listing);
      if (address) {
        const link = element("a", `📍 ${address}`, { color: "#0EA5E9", fontSize: "11px", display: "block" });
        link.href = formatDirectionsHref(address);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.setAttribute("aria-label", `Directions to ${listing.name}: ${address}`);
        link.addEventListener("click", (event) => event.stopPropagation());
        box.appendChild(link);
      }
      if (listing.phone) {
        const href = formatPhoneHref(listing.phone);
        const link = element("a", `📞 ${listing.phone}`, { color: "#0EA5E9", fontSize: "11px", display: "block" });
        link.href = href;
        link.target = "_top";
        link.rel = "noopener noreferrer";
        link.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          openExternalProtocol(href);
        });
        box.appendChild(link);
      }
      if (listing.subscription_active) box.appendChild(element("div", "★ Premium", { color: "#22C55E", fontSize: "11px" }));
      return box;
    };

    // Several branches can share one spot, so the popup lets the person choose which one.
    const chooser = (group: T[], popup: L.Popup) => {
      const box = element("div", undefined, { minWidth: "180px" });
      const showList = () => {
        const list = element("div", undefined, { maxHeight: "170px", overflowY: "auto" });
        group.forEach((listing) => {
          const button = element("button", branchLabel(listing), {
            display: "block", width: "100%", textAlign: "left", padding: "6px 0", color: "#E2E8F0", fontSize: "12px", borderTop: "1px solid #334155",
          });
          button.type = "button";
          button.addEventListener("click", (event) => {
            event.stopPropagation();
            const back = element("button", "← All places here", { color: "#94A3B8", fontSize: "11px", marginBottom: "4px" });
            back.type = "button";
            back.addEventListener("click", (e) => { e.stopPropagation(); showList(); });
            box.replaceChildren(back, details(listing));
            popup.update();
          });
          list.appendChild(button);
        });
        box.replaceChildren(element("strong", `${group.length} places here`), list);
        popup.update();
      };
      showList();
      return box;
    };

    const stackIcon = (count: number) => L.divIcon({
      className: "",
      html: `<div style="background:#0EA5E9;color:#fff;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;border:2px solid #0F172A;box-shadow:0 0 10px rgba(14,165,233,0.5);">${count}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const listPopup = (group: T[]) => {
      const popup = L.popup({ className: "dark-popup" });
      popup.setContent(chooser(group, popup));
      return popup;
    };

    const render = () => {
      layer.clearLayers();
      const zoom = map.getZoom();
      const cells = new Map<string, { x: number; y: number; listing: T; position: [number, number] }[]>();
      pinned.forEach(({ listing, position }) => {
        const { x, y } = map.project(position, zoom);
        const key = `${Math.floor(x / 60)}_${Math.floor(y / 60)}`;
        cells.set(key, [...(cells.get(key) ?? []), { x, y, listing, position }]);
      });

      const singles: { x: number; y: number; text: string; listing: T; position: [number, number] }[] = [];
      cells.forEach((cell) => {
        // Groups of 11 or more become a cluster; smaller ones show every pin.
        if (cell.length > 10) {
          const bounds = L.latLngBounds(cell.map((point) => point.position));
          const marker = L.marker(bounds.getCenter(), { icon: stackIcon(cell.length), title: `${cell.length} places`, alt: `${cell.length} places` });
          marker.on("click", () => {
            const samePoint = bounds.getNorthEast().distanceTo(bounds.getSouthWest()) < 50;
            if (samePoint || map.getZoom() >= 18) listPopup(cell.map((p) => p.listing)).setLatLng(bounds.getCenter()).openOn(map);
            else map.fitBounds(bounds, { padding: [40, 40] });
          });
          marker.addTo(layer);
          return;
        }
        // Pins that would cover each other become one selectable marker at a real stored point.
        groupOverlapping(cell, 14).forEach((group) => {
          const first = group[0];
          if (!first) return;
          if (group.length === 1) {
            singles.push({ ...first, text: branchLabel(first.listing) });
            return;
          }
          const title = `${group.length} places at this spot`;
          const marker = L.marker(first.position, { icon: stackIcon(group.length), title, alt: title });
          const popup = L.popup({ className: "dark-popup", offset: [0, -8] });
          popup.setContent(chooser(group.map((p) => p.listing), popup));
          marker.bindPopup(popup).addTo(layer);
        });
      });

      const labelled = nonOverlappingLabels(singles);
      singles.forEach(({ listing, position, text }, index) => {
        const dot = describe.current.color(listing);
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:14px;height:14px;border-radius:50%;background:${dot};border:2px solid #0F172A;box-shadow:0 0 8px ${dot}80;"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
        L.marker(position, { icon, title: text, alt: text })
          // A text node keeps a stored name from being read as HTML.
          .bindTooltip(textLabel(text), { permanent: labelled.has(index), direction: "top", offset: [0, -10], className: "dark-tooltip" })
          .bindPopup(details(listing), { className: "dark-popup" })
          .addTo(layer);
      });
    };

    // Grouping depends on zoom only. Redrawing on every pan would close an open popup.
    map.on("zoomend", render);
    render();
    if (pinned.length > 0) {
      map.fitBounds(L.latLngBounds(pinned.map((p) => p.position)), { padding: [40, 40], maxZoom: 12, animate: false });
    } else if (searchLocation) {
      const bounds = L.latLng(searchLocation.lat, searchLocation.lng).toBounds(searchRadius * 1609.344 * 2);
      map.fitBounds(bounds, { padding: [20, 20], maxZoom: 12, animate: false });
    }
    return () => { map.off("zoomend", render); };
  }, [listings, searchLocation, searchRadius]);

  return (
    <div className="relative">
      <div ref={containerRef} data-testid="service-map" className="relative h-64 overflow-hidden rounded-xl border border-border md:h-80 z-0" />
      {tileProblem !== "none" && (
        <div role="alert" className="absolute inset-x-3 bottom-7 z-[1000] flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/40 bg-card/95 px-3 py-2 text-xs text-foreground">
          <span>
            {tileProblem === "all" ? "The map background couldn't load." : "Part of the map background couldn't load."} Listings and directions still work.
          </span>
          <button type="button" onClick={() => { setTileProblem("none"); tilesRef.current?.redraw(); }} className="rounded-md bg-primary px-3 py-1 font-semibold text-primary-foreground">
            Retry map
          </button>
        </div>
      )}
      <style>{`
        .dark-tiles { filter: invert(1) hue-rotate(180deg) brightness(0.95) contrast(0.9) saturate(0.6); }
        .leaflet-container { background: #0F172A; }
        .leaflet-control-attribution { background: rgba(15,23,42,0.9) !important; color: #CBD5E1 !important; }
        .leaflet-control-attribution a { color: #38BDF8 !important; }
        .dark-popup .leaflet-popup-content-wrapper { background: #1E293B; border: 1px solid #334155; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.4); }
        .dark-popup .leaflet-popup-tip { background: #1E293B; border: 1px solid #334155; }
        .dark-popup .leaflet-popup-content { margin: 10px 14px; color: #E2E8F0; font-family: Inter, sans-serif; }
        .dark-tooltip { background: #0F172A !important; border: 1px solid #0EA5E9 !important; border-radius: 6px !important; color: #E2E8F0 !important; font-family: 'Rajdhani', sans-serif !important; font-weight: 600 !important; font-size: 11px !important; padding: 2px 8px !important; box-shadow: 0 2px 8px rgba(14,165,233,0.3) !important; }
        .dark-tooltip::before { border-top-color: #0EA5E9 !important; }
        .leaflet-control-zoom a { background: #1E293B !important; color: #E2E8F0 !important; border-color: #334155 !important; }
      `}</style>
    </div>
  );
};

export default ServiceMap;
