"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import useIsMobile from "@/hooks/useMobile";

gsap.registerPlugin(ScrollTrigger);

const WebGLShader = dynamic(() => import("./WebGLShader"), { ssr: false });

/**
 * FinaleOverlay — HTML overlay for the ending section.
 *
 * Renders:
 *  1. Full-screen WebGL shader background (animated light-wave)
 *  2. Double-border framed hero card with logo, heading, tagline, CTA
 *  3. All elements fade in once the #finale section enters the viewport
 */
export default function FinaleOverlay() {
  const isMobile = useIsMobile();
  const [isVisible, setIsVisible] = useState(false);
  const [renderShader, setRenderShader] = useState(false);
  // Use ref instead of state for fadeProgress to avoid React re-renders on every scroll tick
  const fadeProgressRef = useRef(0);
  const isVisibleRef = useRef(false);
  const triggerRef = useRef(null);

  useEffect(() => {
    const targets = ["finale", "about-us"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    if (targets.length === 0) return;

    const visibilityMap = new Map();
    targets.forEach((t) => visibilityMap.set(t.id, false));

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visibilityMap.set(entry.target.id, entry.isIntersecting);
        });
        const shouldRender = Array.from(visibilityMap.values()).some((visible) => visible);
        setRenderShader(shouldRender);
      },
      {
        threshold: 0,
        rootMargin: "150px 0px 150px 0px", // Pre-load slightly before entering view
      }
    );

    targets.forEach((t) => observer.observe(t));

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    // ── Hard Scroll Gate: prevents accidentally skipping Finale ──
    const HARD_SCROLL_THRESHOLD = 380;
    let accumulatedDelta = 0;
    let resetTimer = null;
    let isUnlocked = false;
    let touchStartY = 0;

    // GSAP Animation for #finale section
    const rafId = requestAnimationFrame(() => {
      const finaleEl = document.getElementById("finale");
      if (!finaleEl) return;

      const trigger = ScrollTrigger.create({
        trigger: finaleEl,
        // Start processing as soon as the finale section enters the screen
        start: "top bottom",
        end: "bottom bottom",
        onUpdate: (self) => {
          // Update ref directly — no React re-render
          fadeProgressRef.current = self.progress;

          // Trigger the text/logo and shader pop-in only once the last video screen
          // has scrolled out (about 93% through the screens section)
          const shouldBeVisible = self.progress >= 0.6;
          if (shouldBeVisible !== isVisibleRef.current) {
            isVisibleRef.current = shouldBeVisible;
            setIsVisible(shouldBeVisible);
          }
        },
      });

      triggerRef.current = trigger;
    });

    // Sticky navbar tracker
    const handleScroll = () => {
      const tracker = document.getElementById("nav-tracker");
      const nav = document.getElementById("main-nav");
      if (!tracker || !nav) return;

      const rect = tracker.getBoundingClientRect();
      // When the tracker reaches 24px from top of viewport, snap the navbar
      if (rect.top <= 24) {
        nav.classList.add("nav-fixed-top");
      } else {
        nav.classList.remove("nav-fixed-top");
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    // GSAP Animation to fade out text when scrolling into About Us
    const textContentEl = document.getElementById("finale-text-content");
    const aboutUsEl = document.getElementById("about-us");
    let fadeOutTrigger;
    if (textContentEl && aboutUsEl) {
      fadeOutTrigger = ScrollTrigger.create({
        trigger: aboutUsEl,
        start: "top bottom", // when the top of about-us hits bottom of viewport
        end: "top center",   // fully faded out when about-us reaches center
        scrub: true,
        animation: gsap.to(textContentEl, { opacity: 0, ease: "none" }),
      });
    }

    const handleWheelGate = (e) => {
      const finaleEl = document.getElementById("finale");
      const aboutUsEl = document.getElementById("about-us");
      if (!finaleEl || !aboutUsEl) return;

      const currentY =
        typeof window !== "undefined" && window.__lenis
          ? window.__lenis.scroll
          : window.scrollY;

      const finaleTop = finaleEl.offsetTop;
      const aboutUsTop = aboutUsEl.offsetTop;

      // Check if user is currently inside the Finale section
      const inFinaleSection = currentY >= finaleTop - 30 && currentY < aboutUsTop - 40;

      // Reset unlocked state if user scrolled back up into corridor or down past About Us
      if (currentY < finaleTop - 100) {
        isUnlocked = false;
        accumulatedDelta = 0;
      } else if (currentY >= aboutUsTop - 10) {
        isUnlocked = false;
        accumulatedDelta = 0;
      }

      if (!inFinaleSection) return;

      // Catch high-speed incoming scroll momentum from corridor so it settles right at Finale
      if (!isUnlocked && currentY >= finaleTop - 30 && currentY < finaleTop + 15 && e.deltaY > 0) {
        if (typeof window !== "undefined" && window.__lenis && Math.abs(window.__lenis.velocity || 0) > 1.5) {
          window.__lenis.scrollTo(finaleTop, { immediate: false, duration: 0.3 });
        }
      }

      // Scrolling DOWN while at Finale: require a hard scroll to proceed to About Us
      if (e.deltaY > 0) {
        if (!isUnlocked) {
          e.preventDefault();

          accumulatedDelta += Math.abs(e.deltaY);

          // Subtle tactile spring resistance feedback on the hero card
          const heroWrapper = document.querySelector(".finale-hero-wrapper");
          if (heroWrapper) {
            const pullY = Math.min(16, accumulatedDelta * 0.04);
            heroWrapper.style.transform = `translateY(${pullY}px)`;
          }

          if (accumulatedDelta >= HARD_SCROLL_THRESHOLD) {
            // Threshold reached! Hard scroll detected — unlock and glide to About Us
            isUnlocked = true;
            accumulatedDelta = 0;

            const heroWrapper = document.querySelector(".finale-hero-wrapper");
            if (heroWrapper) {
              heroWrapper.style.transform = "none";
            }

            if (typeof window !== "undefined" && window.__lenis) {
              window.__lenis.scrollTo(aboutUsTop, {
                duration: 1.15,
                easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
              });
            } else {
              window.scrollTo({ top: aboutUsTop, behavior: "smooth" });
            }
          } else {
            // Reset accumulator after a brief pause of inactivity
            clearTimeout(resetTimer);
            resetTimer = setTimeout(() => {
              accumulatedDelta = 0;
              const heroWrapper = document.querySelector(".finale-hero-wrapper");
              if (heroWrapper) {
                heroWrapper.style.transform = "none";
              }
            }, 500);
          }
        }
      } else if (e.deltaY < 0) {
        // Scrolling UP while at Finale: allow scrolling back up into Section 2 corridor
        if (currentY <= finaleTop + 15) {
          isUnlocked = false;
          accumulatedDelta = 0;
          const heroWrapper = document.querySelector(".finale-hero-wrapper");
          if (heroWrapper) {
            heroWrapper.style.transform = "none";
          }
        }
      }
    };

    const handleTouchStart = (e) => {
      touchStartY = e.touches[0].clientY;
    };

    const handleTouchMoveGate = (e) => {
      const finaleEl = document.getElementById("finale");
      const aboutUsEl = document.getElementById("about-us");
      if (!finaleEl || !aboutUsEl) return;

      const currentY =
        typeof window !== "undefined" && window.__lenis
          ? window.__lenis.scroll
          : window.scrollY;

      const finaleTop = finaleEl.offsetTop;
      const aboutUsTop = aboutUsEl.offsetTop;

      const inFinaleSection = currentY >= finaleTop - 30 && currentY < aboutUsTop - 40;
      if (!inFinaleSection) return;

      const currentTouchY = e.touches[0].clientY;
      const diffY = touchStartY - currentTouchY; // Positive = swipe up = scroll down

      if (diffY > 0 && !isUnlocked) {
        e.preventDefault();
        // A hard swipe of > 110px unlocks
        if (diffY > 110) {
          isUnlocked = true;
          if (typeof window !== "undefined" && window.__lenis) {
            window.__lenis.scrollTo(aboutUsTop, {
              duration: 1.15,
              easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            });
          } else {
            window.scrollTo({ top: aboutUsTop, behavior: "smooth" });
          }
        }
      }
    };

    const handleKeyDownGate = (e) => {
      const finaleEl = document.getElementById("finale");
      const aboutUsEl = document.getElementById("about-us");
      if (!finaleEl || !aboutUsEl) return;

      const currentY =
        typeof window !== "undefined" && window.__lenis
          ? window.__lenis.scroll
          : window.scrollY;

      const finaleTop = finaleEl.offsetTop;
      const aboutUsTop = aboutUsEl.offsetTop;

      const inFinaleSection = currentY >= finaleTop - 30 && currentY < aboutUsTop - 40;
      if (!inFinaleSection) return;

      if (["ArrowDown", "PageDown", "Space"].includes(e.code)) {
        if (!isUnlocked) {
          e.preventDefault();
          accumulatedDelta += 200;
          if (accumulatedDelta >= HARD_SCROLL_THRESHOLD) {
            isUnlocked = true;
            accumulatedDelta = 0;
            if (typeof window !== "undefined" && window.__lenis) {
              window.__lenis.scrollTo(aboutUsTop, { duration: 1.15 });
            } else {
              window.scrollTo({ top: aboutUsTop, behavior: "smooth" });
            }
          }
        }
      }
    };

    window.addEventListener("wheel", handleWheelGate, { passive: false });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMoveGate, { passive: false });
    window.addEventListener("keydown", handleKeyDownGate);

    return () => {
      cancelAnimationFrame(rafId);
      triggerRef.current?.kill?.();
      fadeOutTrigger?.kill?.();
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("wheel", handleWheelGate);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMoveGate);
      window.removeEventListener("keydown", handleKeyDownGate);
      clearTimeout(resetTimer);
    };
  }, []);

  return (
    <>
      {/* ── Full-screen WebGL shader background ── */}
      <div
        className={`finale-shader-bg ${isVisible ? "visible" : ""}`}
      >
        {renderShader && <WebGLShader />}
      </div>

      {/* ── Sticky centre content (framed hero card) ── */}
      <div className="finale-pin-track">
      <div className="finale-overlay w-full">
        <div
          className={`finale-hero-wrapper flex flex-col items-center justify-center text-center w-full ${isVisible ? "visible" : ""}`}
        >
          {/* Wrap text content to fade it out separately from the navbar */}
          <div id="finale-text-content" className="flex flex-col items-center justify-center w-full">
            {/* Logo */}
            <img
              src="/kanavu.svg"
              alt="Kanavu"
              className={`finale-logo finale-fade-in-down delay-1 ${isVisible ? "visible" : ""}`}
            />

            {/* Heading */}
            <h2
              className={`finale-heading finale-fade-in delay-2 ${isVisible ? "visible" : ""}`}
            >
              Bringing stories to life
            </h2>

            {/* Tagline */}
            <p
              className={`finale-tagline finale-fade-in delay-2 ${isVisible ? "visible" : ""}`}
            >
              Kerala&apos;s First AI-powered advertising agency.
            </p>

            {/* Course Highlight Badge */}
            <div 
              className={`relative group inline-flex finale-fade-in delay-3 ${isVisible ? "visible" : ""}`}
              style={{ marginTop: '2rem', marginBottom: '0' }}
            >
              {/* Subtle glow behind */}
              <div className="absolute -inset-1 bg-gradient-to-r from-violet-600/20 to-fuchsia-600/20 blur-xl group-hover:opacity-75 transition duration-1000 opacity-50" style={{ borderRadius: '2.5rem' }}></div>
              
              {/* Main Container - Elegant Glass */}
              <div 
                className="relative flex flex-col md:flex-row items-center bg-white/[0.02] backdrop-blur-xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.3)] hover:border-white/20 transition-colors duration-500"
                style={{ 
                  padding: '1.25rem 2rem', 
                  gap: '1.5rem', 
                  borderRadius: '2.5rem' 
                }}
              >
                
                {/* Left Side */}
                <div className="flex flex-col items-center md:items-start justify-center text-center md:text-left">
                  <span 
                    className="uppercase text-[#a78bfa] font-semibold mb-2 drop-shadow-[0_0_8px_rgba(167,139,250,0.5)]" 
                    style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '11px', letterSpacing: '0.3em' }}
                  >
                    Register Now
                  </span>
                  
                  <div className="flex items-center" style={{ gap: '0.75rem' }}>
                    <span className="text-xl text-white/60 font-medium" style={{ fontFamily: 'var(--font-mono, monospace)' }}>INR:</span>
                    <span className="font-bold tracking-tight text-white" style={{ fontFamily: 'var(--font-sans, sans-serif)', fontSize: '3rem', lineHeight: '1' }}>
                      20,000
                    </span>
                  </div>
                  
                  <span className="mt-3 flex items-center justify-center md:justify-start text-white/50 uppercase font-mono" style={{ gap: '0.5rem', fontSize: '10px', letterSpacing: '0.15em' }}>
                    <span className="bg-white/20 hidden md:block" style={{ width: '1rem', height: '1px' }}></span>
                    AI Filmmaking Masterclass
                  </span>
                </div>

                {/* Separator (Hide on mobile) */}
                <div className="hidden md:block bg-gradient-to-b from-transparent via-white/15 to-transparent" style={{ width: '1px', height: '5rem' }}></div>

                {/* Right Side */}
                <div className="flex flex-col justify-center items-center">
                  <button className="flex items-center border border-white/20 bg-white/5 hover:bg-white/10 hover:border-white/40 transition-all duration-300 shadow-[0_0_15px_rgba(255,255,255,0.05)] hover:shadow-[0_0_20px_rgba(255,255,255,0.1)]" style={{ gap: '0.75rem', padding: '0.875rem 2.5rem', borderRadius: '9999px' }}>
                    <span className="rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.8)] animate-pulse" style={{ width: '6px', height: '6px' }}></span>
                    <span className="text-white font-medium tracking-wide" style={{ fontFamily: 'var(--font-sans, sans-serif)', fontSize: '15px' }}>
                      Register
                    </span>
                  </button>
                </div>

              </div>
            </div>

          </div>
        </div>

        {/* Navbar with liquid glass effect and scroll tracking */}
        <div
          id="nav-tracker"
          className={`w-full flex justify-center finale-fade-in delay-3 ${isVisible ? "visible" : ""}`}
          style={{ minHeight: "50px", marginTop: "2rem" }}
        >
          <nav
            id="main-nav"
            className="finale-navbar-glass"
          >
            <span className="finale-navbar-glass-bg" />
            <div className="finale-navbar-links">
              <a href="#work" className="finale-navbar-link">Work</a>
              <a href="#about-us" className="finale-navbar-link">About</a>
              <a href="#team" className="finale-navbar-link">Team</a>
              <a href="#contact" className="finale-navbar-link">Contact</a>
            </div>
          </nav>
        </div>
      </div>
      </div>
    </>
  );
}
