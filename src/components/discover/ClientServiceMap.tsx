import { useEffect, useState } from "react";
import type ServiceMap from "./ServiceMap";
import type { MapListing } from "./ServiceMap";

type MapComponent = typeof ServiceMap;

/**
 * The map library needs a browser, so it is loaded after the page appears
 * rather than while the page is prepared on the server.
 */
const ClientServiceMap = <T extends MapListing>(props: Parameters<typeof ServiceMap<T>>[0]) => {
  const [Map, setMap] = useState<MapComponent | null>(null);

  useEffect(() => {
    let active = true;
    void import("./ServiceMap").then((module) => {
      if (active) setMap(() => module.default);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!Map) return <div aria-busy="true" aria-label="Loading map" className="h-64 rounded-xl border border-border bg-card md:h-80" />;
  return <Map {...props} />;
};

export default ClientServiceMap;
