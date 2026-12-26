import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A sensitive value held in memory only. It disappears after `ttlMs`, when the app is
 * backgrounded or left, when `scope` (who is looking at whom) changes, and on unmount.
 */
export function useEphemeralValue<T>(scope: string, ttlMs: number) {
  const [held, setHeld] = useState<{ scope: string; value: T; until: number } | null>(null);
  // Bumped on every clear so that a reply still in flight is thrown away.
  const generation = useRef(0);

  const clear = useCallback(() => {
    generation.current += 1;
    setHeld(null);
  }, []);

  useEffect(() => clear, [scope, clear]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") clear();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", clear);
    window.addEventListener("blur", clear);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("blur", clear);
    };
  }, [clear]);

  useEffect(() => {
    if (!held) return;
    const timer = window.setTimeout(clear, Math.max(0, held.until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [held, clear]);

  /** Call before a request; the returned setter is ignored if anything cleared in between. */
  const capture = useCallback(() => {
    const started = generation.current;
    return (value: T) => {
      if (started !== generation.current || document.visibilityState === "hidden") return false;
      setHeld({ scope, value, until: Date.now() + ttlMs });
      return true;
    };
  }, [scope, ttlMs]);

  const current = held?.scope === scope ? held : null;
  return { value: current?.value ?? null, until: current?.until ?? null, capture, clear };
}
