"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { trackProjectDetailsExpand } from "@/lib/firebase-analytics";

export function ProjectDisclosure({ id, label, slug, children }: { id: string; label: string; slug: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const revealFragment = () => {
      if (!ref.current || ref.current.open || !window.location.hash) return;
      let anchor: Element | null;
      try {
        anchor = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      } catch {
        return;
      }
      if (!anchor || !ref.current.contains(anchor)) return;
      ref.current.open = true;
      if (anchor !== ref.current) anchor.scrollIntoView({ block: "start", behavior: "instant" });
    };
    revealFragment();
    window.addEventListener("hashchange", revealFragment);
    return () => window.removeEventListener("hashchange", revealFragment);
  }, []);

  return (
    <details ref={ref} id={id} className="scroll-mt-6 border-b border-border">
      <summary
        className="py-4 text-base font-medium hover:text-link"
        onClick={(event) => {
          if (!ref.current?.open) trackProjectDetailsExpand(slug, id, event.currentTarget);
        }}
      >
        {label}
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}
