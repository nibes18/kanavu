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
      const heroEl = document.getElementById("hero");
      const finaleEl = document.getElementById("finale");
      if (!heroEl || !finaleEl || !bgRef.current) return;

      const updateOpacity = () => {
        if (!bgRef.current) return;
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const heroHeight = heroEl.offsetHeight || window.innerHeight;
        const finaleTop = finaleEl.offsetTop || document.body.scrollHeight;

        let targetOpacity = 0;
        if (scrollY < heroHeight) {
          const hp = scrollY / heroHeight;
          // Fade in smoothly as camera approaches and passes through logo, reaching full 0.92 opacity near the end of the hero
          // Same curve as the tunnel's reveal (VideoFrames.tunnelReveal), computed from the
          // camera depth this scroll position maps to (see Scene.heroCameraZ).
          const t = Math.min(1, Math.max(0, (hp - 0.72) / 0.28));
          const camZ = -2 - 7.25 * (0.4 * t + 0.6 * t * t);
          const e = Math.min(1, Math.max(0, (-2.5 - camZ) / 6));
          targetOpacity = e * e * (3 - 2 * e) * 0.92;
        } else if (scrollY < finaleTop) {
          // Locked at full vibrant cosmic background throughout Section 2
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
        trigger: heroEl,
        start: "top top",
        end: "bottom top",
        onUpdate: updateOpacity,
      }));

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
        backgroundImage: "url('/sec2_bg.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        mixBlendMode: "screen", // Prevents the overlay from aggressively washing out the 3D bright objects
        opacity: 0, // start hidden
        zIndex: 1,
        willChange: "opacity"
      }}
    >
      {/* 1. Full-Page Ambient Cosmic Smoke Clouds (Corners & Edges) */}
      <div
        style={{
          position: "absolute",
          inset: "-5%",
          width: "110%",
          height: "110%",
          backgroundImage: `
            radial-gradient(ellipse at 15% 85%, rgba(147, 51, 234, 0.45) 0%, transparent 55%),
            radial-gradient(ellipse at 85% 75%, rgba(168, 85, 247, 0.42) 0%, transparent 50%),
            radial-gradient(ellipse at 10% 25%, rgba(192, 132, 252, 0.35) 0%, transparent 45%),
            radial-gradient(ellipse at 90% 20%, rgba(126, 34, 206, 0.38) 0%, transparent 50%),
            radial-gradient(ellipse at 50% 90%, rgba(107, 33, 168, 0.5) 0%, transparent 60%)
          `,
          mixBlendMode: "screen",
          pointerEvents: "none",
        }}
      />

      {/* 2. Full-Page Billowing Smoke Texture Layer */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 500 500' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='smokeNoise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.009' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='1 0 0 0 0.7  0 1 0 0 0.45  0 0 1 0 0.95  0 0 0 1 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23smokeNoise)' opacity='0.75'/%3E%3C/svg%3E")`,
          backgroundSize: "500px 500px",
          mixBlendMode: "screen",
          opacity: 0.4,
          maskImage: "radial-gradient(ellipse at center, rgba(0,0,0,0.3) 15%, rgba(0,0,0,0.85) 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, rgba(0,0,0,0.3) 15%, rgba(0,0,0,0.85) 75%)",
          pointerEvents: "none",
        }}
      />

      {/* 3. Ambient Rolling Ground Smoke Haze */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(to top, rgba(88, 28, 135, 0.55) 0%, rgba(46, 16, 101, 0.32) 32%, transparent 60%)",
          mixBlendMode: "screen",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
