"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/* ── Scroll "weight" inside the screens + background section (#nebula) ──
   A normal wheel notch scrolls as usual, but a very fast flick can only run
   a limited distance ahead of the page, so the camera never rushes past the
   screens. Touch and keyboard scrolling are unchanged. */
const WHEEL_EVENT_MAX = 100;     // px counted per wheel event
const WHEEL_LEAD = 0.7;          // furthest the scroll target may run ahead, in viewport heights
const WHEEL_DURATION = 0.9;      // seconds for the page to catch up to the target
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

/**
 * SmoothScroll — initialises Lenis and wires it into
 * GSAP ScrollTrigger so every GSAP scroll-driven animation
 * uses the same smooth-scrolling instance.
 */
export default function SmoothScroll({ children }) {
  const lenisRef = useRef(null);

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // easeOutExpo
      orientation: "vertical",
      gestureOrientation: "vertical",
      smoothWheel: true,
      touchMultiplier: 2,
    });

    lenisRef.current = lenis;
    if (typeof window !== "undefined") {
      window.__lenis = lenis;
    }

    // Sync Lenis scroll position → GSAP ScrollTrigger
    lenis.on("scroll", ScrollTrigger.update);

    // Weighted wheel inside the screens section (runs before Lenis' own handler)
    let goal = 0;
    let lastWheel = 0;
    const onWheel = (e) => {
      if (e.ctrlKey) return; // pinch-zoom
      const section = document.getElementById("nebula");
      if (!section) return;
      const top = section.getBoundingClientRect().top + window.scrollY;
      const bottom = top + section.offsetHeight;
      const y = lenis.scroll;
      if (y < top - 4 || y > bottom - 4) return; // normal scrolling everywhere else

      e.preventDefault();
      e.stopPropagation();

      const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1;
      const delta = Math.max(-WHEEL_EVENT_MAX, Math.min(WHEEL_EVENT_MAX, e.deltaY * unit));

      const now = performance.now();
      if (now - lastWheel > 150 || Math.abs(goal - y) < 1) goal = y;
      lastWheel = now;

      const lead = window.innerHeight * WHEEL_LEAD;
      goal = Math.max(y - lead, Math.min(y + lead, goal + delta));
      goal = Math.max(0, Math.min(document.documentElement.scrollHeight - window.innerHeight, goal));
      lenis.scrollTo(goal, { duration: WHEEL_DURATION, easing: easeOutCubic });
    };
    document.addEventListener("wheel", onWheel, { passive: false, capture: true });

    // Use GSAP ticker so Lenis + ScrollTrigger share the same RAF loop
    const tickerCallback = (time) => {
      lenis.raf(time * 1000); // GSAP gives seconds, Lenis expects ms
    };
    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(500, 33); // Smooth out frame drops instead of jumping

    return () => {
      document.removeEventListener("wheel", onWheel, { capture: true });
      gsap.ticker.remove(tickerCallback);
      lenis.destroy();
      lenisRef.current = null;
      if (typeof window !== "undefined") {
        window.__lenis = null;
      }
    };
  }, []);

  return <>{children}</>;
}
