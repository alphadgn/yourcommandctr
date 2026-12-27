import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Measure the actual first ten cards, including wrapped addresses and review panels. */
export default function ServiceListingContainer({ children, resetKey }: { children: ReactNode; resetKey: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const outer = viewport.current, inner = content.current;
    if (!outer || !inner) return;
    outer.scrollTop = 0;
    const measure = () => {
      const cards = Array.from(inner.children);
      if (cards.length <= 10) { outer.style.maxHeight = "none"; return; }
      outer.style.maxHeight = `${cards[9].getBoundingClientRect().bottom - inner.getBoundingClientRect().top}px`;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    Array.from(inner.children).slice(0, 10).forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [children, resetKey]);
  return <div ref={viewport} role="region" aria-label="Service listings" tabIndex={0}
    className="overflow-y-auto overscroll-y-contain rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
    <div ref={content} className="flex flex-col gap-3">{children}</div>
  </div>;
}