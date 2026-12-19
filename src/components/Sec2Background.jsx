"use client";

import { useEffect, useRef } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { gsap } from "gsap";

gsap.registerPlugin(ScrollTrigger);

export default function Sec2Background() {
  const bgRef = useRef(null);

  useEffect(() => {
    const triggers = [];
    let scrollListener = null;

    const rafId = requestAnimationFrame(() => {
      const finaleEl = document.getElementById("finale");
      if (!finaleEl || !bgRef.current) return;

      const updateOpacity = () => {
        if (!bgRef.current) return;
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const finaleTop = finaleEl.offsetTop || document.body.scrollHeight;

        let targetOpacity = 0;
        if (scrollY < finaleTop) {
          targetOpacity = 0.92;
        } else {
          // Fade out during finale
          const fp = Math.min(1, (scrollY - finaleTop) / (finaleEl.offsetHeight || window.innerHeight));
          targetOpacity = 0.92 * Math.max(0, 1 - fp * 1.5);
        }

        bgRef.current.style.opacity = targetOpacity;
      };

      scrollListener = updateOpacity;
      // Realtime scroll listener for instant, lag-free background transition
      window.addEventListener("scroll", updateOpacity, { passive: true });
      updateOpacity(); // Initial calculation on mount

      triggers.push(ScrollTrigger.create({
        trigger: finaleEl,
        start: "top bottom",
        end: "bottom bottom",
        onUpdate: updateOpacity,
      }));

      bgRef.current.__st = triggers;
    });

    return () => {
      cancelAnimationFrame(rafId);
      triggers.forEach(t => t.kill?.());
      if (scrollListener) {
        window.removeEventListener("scroll", scrollListener);
      }
    };
  }, []);

  return (
    <div
      ref={bgRef}
      className="pointer-events-none select-none"
      style={{
        position: "fixed",
        inset: 0,
        backgroundImage: "url('/sec3_galaxy.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        mixBlendMode: "screen", // Prevents the overlay from aggressively washing out the 3D bright objects
        opacity: 0, // start hidden
        zIndex: 1,
        willChange: "opacity"
      }}
     />
  );
}
