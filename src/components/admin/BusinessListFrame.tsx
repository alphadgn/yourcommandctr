import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Search } from "lucide-react";

interface Props {
  query: string;
  onQuery: (value: string) => void;
  shown: number;
  total: number;
  children: ReactNode;
}

/** Search box above a screen-sized list that scrolls inside itself. */
export function BusinessListFrame({ query, onQuery, shown, total, children }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [query]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          aria-label="Search businesses"
          placeholder="Search name, type, address or phone"
          className="w-full rounded-lg border border-border bg-secondary py-2.5 pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden md:text-sm"
        />
      </div>
      <p className="text-center text-xs text-muted-foreground" aria-live="polite">{shown} of {total} businesses</p>
      <div
        ref={list}
        role="region"
        aria-label="Business list"
        tabIndex={0}
        className="max-h-[65dvh] overflow-auto rounded-xl border border-border bg-card shadow-card focus-visible:outline-2 focus-visible:outline-primary [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-secondary"
      >
        {children}
      </div>
    </div>
  );
}
