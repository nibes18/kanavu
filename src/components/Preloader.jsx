"use client";

import { useEffect, useRef, useState } from "react";

const MIN_MS = 2000; // long enough to see the wave
const MAX_MS = 6000; // nobody waits longer than this
const SEEN_KEY = "kk-loaded";
const LOGO = "/kanavulogo_loader.webp";

/* Loading screen: the logo fills with a wave as the first screen's assets arrive,
   then zooms away into the site. Plays once per browser session (?loader=1 replays). */
export default function Preloader() {
  const [phase, setPhase] = useState("loading"); // loading → leaving → done
  const fillRef = useRef(null);
  const textRef = useRef(null);

  useEffect(() => {
    const replay = new URLSearchParams(window.location.search).get("loader") === "1";
    let seen = false;
    try { seen = !replay && sessionStorage.getItem(SEEN_KEY) === "1"; } catch {}
    if (seen) {
      const id = requestAnimationFrame(() => setPhase("done"));
      return () => cancelAnimationFrame(id);
    }

    // Hold the page still while loading (window capture runs before the smooth scroller)
    const block = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const opts = { capture: true, passive: false };
    window.addEventListener("wheel", block, opts);
    window.addEventListener("touchmove", block, opts);
    document.body.style.overflow = "hidden";
    const release = () => {
      window.removeEventListener("wheel", block, opts);
      window.removeEventListener("touchmove", block, opts);
      document.body.style.overflow = "";
    };

    // What the first view needs
    let logoReady = false, bgReady = false, fontsReady = false;
    const load = (src, done) => {
      const img = new Image();
      img.onload = img.onerror = done;
      img.src = src;
    };
    load(LOGO, () => { logoReady = true; });
    load("/sec3_galaxy.jpg", () => { bgReady = true; });
    document.fonts.ready.then(() => { fontsReady = true; });

    const start = performance.now();
    let shown = 0;
    let leaveTimer;
    const timer = setInterval(() => {
      const elapsed = performance.now() - start;
      const video = document.querySelector('#video-portals-root video[src$="/videos/1.mp4"]');
      const videoPart = !video ? 0 : video.readyState >= 3 ? 1 : video.readyState / 4;
      const loaded = elapsed >= MAX_MS
        ? 100
        : (logoReady ? 10 : 0) + (bgReady ? 20 : 0) + (fontsReady ? 20 : 0) + videoPart * 50;
      // Never faster than the minimum time, and never backwards
      const target = Math.min(loaded, (elapsed / MIN_MS) * 100);
      shown = Math.max(shown, Math.min(target, shown + 4));

      if (fillRef.current) {
        // the extra 28px keeps the wave crest hidden while empty
        fillRef.current.style.transform = `translateY(calc(${100 - shown}% + ${(1 - shown / 100) * 28}px))`;
      }
      if (textRef.current) textRef.current.textContent = `${Math.round(shown)}%`;

      if (shown >= 100) {
        clearInterval(timer);
        try { sessionStorage.setItem(SEEN_KEY, "1"); } catch {}
        leaveTimer = setTimeout(() => {
          release();
          setPhase("leaving");
          leaveTimer = setTimeout(() => setPhase("done"), 900);
        }, 300);
      }
    }, 60);

    return () => {
      clearInterval(timer);
      clearTimeout(leaveTimer);
      release();
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div className={`kk-loader${phase === "leaving" ? " kk-loader-leaving" : ""}`} role="status" aria-label="Loading">
      <div className="kk-loader-zoom">
        <div className="kk-loader-logo">
          <div ref={fillRef} className="kk-loader-fill" />
        </div>
      </div>
      <div ref={textRef} className="kk-loader-percent">0%</div>
    </div>
  );
}
