import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Fit at most three actual cards, capped to the screen height on small devices. */
export default function ServiceListingContainer({ children, resetKey }: { children: ReactNode; resetKey: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const outer = viewport.current, inner = content.current;
    if (!outer || !inner) return;
    outer.scrollTop = 0;
    const measure = () => {
      const cards = Array.from(inner.children);
      if (!cards.length) { outer.style.maxHeight = "70dvh"; return; }
      const lastVisible = cards[Math.min(cards.length, 3) - 1];
      if (!lastVisible) return;
      const height = lastVisible.getBoundingClientRect().bottom - inner.getBoundingClientRect().top;
      outer.style.maxHeight = `min(${height}px, 70dvh)`;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    Array.from(inner.children).slice(0, 3).forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [children, resetKey]);
  return <div ref={viewport} role="region" aria-label="Service listings" tabIndex={0}
    className="overflow-y-auto rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
    <div ref={content} className="flex flex-col gap-3">{children}</div>
  </div>;
}