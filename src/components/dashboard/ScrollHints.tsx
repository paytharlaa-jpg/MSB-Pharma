"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Scroll hints for wide tables on phones and tablets:
 *  - each sideways-scrollable box fades out on the side(s) that have more content
 *    (data-scroll-hint="left" | "right" | "both", styled in globals.css);
 *  - a small "Swipe to see more" badge shows while such a table is on screen, until the user swipes once.
 */
export function ScrollHints() {
  const pathname = usePathname();
  const [showBadge, setShowBadge] = useState(false);

  useEffect(() => {
    let swiped = false;
    const watched = new WeakSet<Element>();

    const update = (el: HTMLElement) => {
      const canLeft = el.scrollLeft > 2;
      const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      const hint = canLeft && canRight ? "both" : canRight ? "right" : canLeft ? "left" : "";
      if (hint) el.dataset.scrollHint = hint;
      else delete el.dataset.scrollHint;
      return canRight;
    };

    const scan = () => {
      const boxes = Array.from(document.querySelectorAll<HTMLElement>("main .overflow-x-auto, main .overflow-auto"));
      let visibleWide = false;
      for (const el of boxes) {
        if (!watched.has(el)) {
          watched.add(el);
          el.addEventListener(
            "scroll",
            () => {
              if (el.scrollLeft > 8) {
                swiped = true;
                setShowBadge(false);
              }
              update(el);
            },
            { passive: true }
          );
        }
        const more = update(el);
        if (more) {
          const r = el.getBoundingClientRect();
          if (r.bottom > 80 && r.top < window.innerHeight - 40) visibleWide = true;
        }
      }
      setShowBadge(!swiped && visibleWide && window.innerWidth < 1024);
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(scan, 150);
    };
    schedule();
    const main = document.querySelector("main");
    const mo = new MutationObserver(schedule);
    if (main) mo.observe(main, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      clearTimeout(timer);
      mo.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
    };
  }, [pathname]);

  if (!showBadge) return null;
  return (
    <div
      role="status"
      className="lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full bg-slate-900/85 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-lg pointer-events-none"
    >
      <span className="scroll-hint-arrows" aria-hidden="true">
        &#8644;
      </span>
      Swipe the table sideways to see more
    </div>
  );
}
