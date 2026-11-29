"use client";

import { useRef, useMemo, useEffect, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MeshReflectorMaterial, Html, Line } from "@react-three/drei";

gsap.registerPlugin(ScrollTrigger);

/* ── Tuneable layout ── */
const NUM_FRAMES = 21; // Extended to allow extra tunnel frames after the 5 zigzag boxes
const FRAME_WIDTH = 12;
const FRAME_HEIGHT = 7;
const FLOOR_Y = -FRAME_HEIGHT / 2; // Floor surface perfectly aligns with the bottom of the box frames
const START_Z = -5;
const END_Z = -80;
const PASS_FADE_DISTANCE = 4;
const GLOW_COLOR = "#7cacf8"; // Soft blue-white neon

/* ── Studio Service Metadata for Floating Portals ── */
const STUDIO_TRACKS = [
  {
    title: "Advertising",
    subtitle: "Your partners. From concept art to final renders.",
  },
  {
    title: "Cinematics",
    subtitle: "Story-driven worlds with cutting-edge visual craft.",
  },
  {
    title: "Visual Effects",
    subtitle: "Physics-aware simulations and neural VFX pipelines.",
  },
  {
    title: "Virtual Production",
    subtitle: "Real-time environments built for photoreal immersion.",
  },
  {
    title: "Creative Direction",
    subtitle: "End-to-end studio execution from script to screen.",
  },
];

/* ────────────────────────────────────────────────────────────────────────── */
/*  Holographic wireframe outline                                            */
/* ────────────────────────────────────────────────────────────────────────── */
function TunnelFrame({ z }) {
  const groupRef = useRef();
  const lastOpacity = useRef(-1);
  const { camera } = useThree();

  // Only an arch: bottom-left -> top-left -> top-right -> bottom-right
  const archPoints = useMemo(() => {
    const hw = FRAME_WIDTH / 2;
    const hh = FRAME_HEIGHT / 2;
    return [
      [-hw, -hh, 0], // Bottom left
      [-hw, hh, 0],  // Top left
      [hw, hh, 0],   // Top right
      [hw, -hh, 0],  // Bottom right
    ];
  }, []);

  // Fade out frames as camera passes them
  useFrame(() => {
    if (!groupRef.current) return;
    const camZ = camera.position.z;
    const distToCamera = camZ - z;

    // Smooth entry as camera exits logo (camZ <= 3.0) and smooth exit before finale (camZ >= -87)
    const entryProgress = THREE.MathUtils.clamp((3.0 - camZ) / 3.0, 0, 1);
    const exitProgress = THREE.MathUtils.clamp((camZ - (-87)) / 7.0, 0, 1);
    const tunnelFade = entryProgress * exitProgress;

    if (tunnelFade <= 0.001) {
      groupRef.current.visible = false;
      return;
    }
    groupRef.current.visible = true;

    let opacity = 0;

    if (distToCamera > 0) {
      // Fade out far away frames for a realistic depth effect
      const FADE_START = 15;
      const FADE_END = 55;

      if (distToCamera < FADE_START) {
        opacity = 1;
      } else if (distToCamera < FADE_END) {
        opacity = 1 - ((distToCamera - FADE_START) / (FADE_END - FADE_START));
      } else {
        opacity = 0.05;
      }
    } else if (distToCamera <= 0 && distToCamera > -PASS_FADE_DISTANCE) {
      const passProgress = Math.abs(distToCamera) / PASS_FADE_DISTANCE;
      opacity = 1 - passProgress;
    }

    const finalOpacity = opacity * tunnelFade;

    // Only update material opacity if it actually changed
    if (Math.abs(lastOpacity.current - finalOpacity) > 0.005) {
      lastOpacity.current = finalOpacity;
      groupRef.current.traverse((child) => {
        if (child.material) {
          child.material.opacity = Math.max(0, finalOpacity);
        }
      });
    }
  });

  return (
    <group ref={groupRef} position={[0, 0, z]} visible={false}>
      {/* Main arch outline — thick neon */}
      <Line
        points={archPoints}
        color={GLOW_COLOR}
        lineWidth={3.5}
        transparent
        opacity={1}
        depthTest={true}
      />
      {/* Inner glow pass for bloom */}
      <Line
        points={archPoints}
        color="#ffffff"
        lineWidth={1.5}
        transparent
        opacity={1}
        depthTest={true}
      />
    </group>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Dynamic Video Portal                                                     */
/* ────────────────────────────────────────────────────────────────────────── */
function VideoPortal({ z, portalIndex, videoSrc }) {
  const groupRef = useRef();
  const planeGroupRef = useRef();
  const lastOpacity = useRef(-1);
  const videoRef = useRef(null);
  const htmlVideoRef = useRef(null);
  const textureRef = useRef(null);
  const htmlContainerRef = useRef(null);
  const textRef = useRef(null);
  const { camera } = useThree();
  const [videoTexture, setVideoTexture] = useState(null);
  const [portalNode, setPortalNode] = useState(null);

  // Connect to the top-level HTML portal container (above Sec2Background)
  useEffect(() => {
    const el = document.getElementById("video-portals-root");
    if (el) {
      const raf = requestAnimationFrame(() => setPortalNode(el));
      return () => cancelAnimationFrame(raf);
    }
  }, []);

  // Manage WebGL reflection video element and texture lifecycle
  useEffect(() => {
    if (typeof document === "undefined" || !videoSrc) return;

    const video = document.createElement("video");
    video.src = videoSrc;
    video.preload = "auto";
    video.loop = true;
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("autoplay", "");

    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    // Fix ShapeGeometry's default world-space UV mapping for 4.8 x 2.7
    const vw = 4.8;
    const vh = 2.7;
    tex.repeat.set(1 / vw, 1 / vh);
    tex.offset.set(0.5, 0.5);

    videoRef.current = video;
    textureRef.current = tex;

    const playVideo = () => {
      if (video.paused) {
        video.play().catch(() => { });
      }
    };

    video.addEventListener("loadeddata", playVideo);
    video.addEventListener("canplay", playVideo);
    video.addEventListener("ended", () => {
      video.currentTime = 0;
      playVideo();
    });
    playVideo();

    const rafId = requestAnimationFrame(() => {
      setVideoTexture(tex);
    });

    return () => {
      cancelAnimationFrame(rafId);
      video.removeEventListener("loadeddata", playVideo);
      video.removeEventListener("canplay", playVideo);
      video.pause();
      video.removeAttribute("src");
      video.load();
      tex.dispose();
      videoRef.current = null;
      textureRef.current = null;
    };
  }, [videoSrc]);

  // Global user gesture fallback to ensure all videos unlock on first touch/scroll
  useEffect(() => {
    const unlock = () => {
      if (videoRef.current?.paused) videoRef.current.play().catch(() => { });
      if (htmlVideoRef.current?.paused) htmlVideoRef.current.play().catch(() => { });
    };
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    window.addEventListener("touchstart", unlock, { once: true, passive: true });
    window.addEventListener("keydown", unlock, { once: true, passive: true });
    window.addEventListener("scroll", unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("scroll", unlock);
    };
  }, []);

  // Zigzag position: Left/Right alternation framed comfortably within viewport
  // Positioned at +/-2.55 so screens and typography remain completely in-frame with generous margins
  const targetX = portalIndex % 2 === 0 ? -2.55 : 2.55;
  const track = STUDIO_TRACKS[portalIndex - 1] || STUDIO_TRACKS[0];

  // Inward rotation: left screen angles inward toward the right side (+10°), right screen angles inward toward the left side (-10°)
  const rotY = targetX < 0 ? (10 * Math.PI) / 180 : -(10 * Math.PI) / 180;

  useFrame(() => {
    if (!groupRef.current || !planeGroupRef.current) return;
    const camZ = camera.position.z;
    const distToCamera = camZ - z;

    // Smooth entry as camera exits logo (camZ <= 3.0) and smooth exit before finale (camZ >= -87)
    const entryProgress = THREE.MathUtils.clamp((3.0 - camZ) / 3.0, 0, 1);
    const exitProgress = THREE.MathUtils.clamp((camZ - (-87)) / 7.0, 0, 1);
    const tunnelFade = entryProgress * exitProgress;
    const isTunnelActive = tunnelFade > 0.001;

    // Focused interactive playback: play only when camera is positioned in front of this specific screen (dist ≈ 8.25)
    const isScreenActive = isTunnelActive && Math.abs(distToCamera - 8.25) < 4.5;

    if (isScreenActive) {
      if (videoRef.current && videoRef.current.paused) {
        videoRef.current.play().catch(() => { });
      }
      if (htmlVideoRef.current && htmlVideoRef.current.paused) {
        htmlVideoRef.current.play().catch(() => { });
      }
    } else {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
      if (htmlVideoRef.current && !htmlVideoRef.current.paused) {
        htmlVideoRef.current.pause();
      }
    }

    // Always maintain same natural 1:1 scale and fixed X position with 10 degree inward rotation to the left
    groupRef.current.position.x = targetX;
    planeGroupRef.current.scale.setScalar(1);
    planeGroupRef.current.rotation.y = rotY;

    // Visibility: visible in tunnel up to 55 units ahead, fade out smoothly when camera passes through
    let isVisible = false;
    let opacity = 0;

    if (isTunnelActive) {
      if (distToCamera > 0 && distToCamera < 55) {
        isVisible = true;
        if (distToCamera > 35) {
          opacity = 1 - (distToCamera - 35) / 20;
        } else {
          opacity = 1;
        }
      } else if (distToCamera <= 0 && distToCamera > -PASS_FADE_DISTANCE) {
        isVisible = true;
        const passProgress = Math.abs(distToCamera) / PASS_FADE_DISTANCE;
        opacity = 1 - passProgress;
      }
    }

    const finalOpacity = opacity * tunnelFade;
    groupRef.current.visible = isVisible && finalOpacity > 0.01;

    // Directly control the portaled HTML element's display & opacity so it never bleeds into other sections
    if (htmlContainerRef.current) {
      if (isVisible && finalOpacity > 0.01) {
        htmlContainerRef.current.style.display = "flex";
        htmlContainerRef.current.style.opacity = Math.max(0, finalOpacity);
      } else {
        htmlContainerRef.current.style.display = "none";
        htmlContainerRef.current.style.opacity = "0";
      }
    }

    // Only show prominent title & subtitle on the active screen currently in front of viewer
    if (textRef.current) {
      if (isScreenActive && finalOpacity > 0.1) {
        textRef.current.style.opacity = "1";
        textRef.current.style.transform = "translateX(-50%) translateY(0px)";
      } else {
        textRef.current.style.opacity = "0";
        textRef.current.style.transform = "translateX(-50%) translateY(20px)";
      }
    }

    // Only update 3D material opacity when it actually changes
    if (Math.abs(lastOpacity.current - finalOpacity) > 0.005) {
      lastOpacity.current = finalOpacity;
      planeGroupRef.current.traverse((child) => {
        if (child.material) {
          child.material.opacity = Math.max(0, finalOpacity);
        }
      });
    }
  });

  const vw = 4.8;
  const vh = 2.7; // 16:9 aspect
  const hw = vw / 2;
  const hh = vh / 2;
  const radius = 0.15; // Curved edge radius

  // Generate curved shape and curved border outline
  const { roundedRectShape, curvedBorderPoints } = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-hw + radius, -hh);
    shape.lineTo(hw - radius, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + radius);
    shape.lineTo(hw, hh - radius);
    shape.quadraticCurveTo(hw, hh, hw - radius, hh);
    shape.lineTo(-hw + radius, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - radius);
    shape.lineTo(-hw, -hh + radius);
    shape.quadraticCurveTo(-hw, -hh, -hw + radius, -hh);

    // Extract points and close the loop for the Line component
    const pts = shape.getPoints(10).map(p => [p.x, p.y, 0]);
    pts.push(pts[0]);

    return { roundedRectShape: shape, curvedBorderPoints: pts };
  }, [hw, hh]);

  return (
    <group ref={groupRef} position={[targetX, 0, z + 0.5]} visible={false}>
      {/* Target inner group allows clean scaling and 10 degree inward rotation to the left */}
      <group ref={planeGroupRef} rotation={[0, rotY, 0]}>

        {/* Full Black Backdrop: solid rock behind image */}
        <mesh name="backdrop" position={[0, 0, -0.01]} renderOrder={996}>
          <shapeGeometry args={[roundedRectShape]} />
          <meshBasicMaterial
            color="#000000"
            transparent={false}
            opacity={1}
            fog={false}
            depthTest={true}
            depthWrite={true}
          />
        </mesh>

        {/* Video Plane rendering exactly over the black backdrop */}
        {videoTexture && (
          <mesh name="videoMesh" renderOrder={997}>
            <shapeGeometry args={[roundedRectShape]} />
            <meshBasicMaterial
              map={videoTexture}
              color="#ffffff"
              transparent={false}
              opacity={1}
              toneMapped={true}
              fog={false}
              depthTest={true}
              depthWrite={true}
            />
          </mesh>
        )}

        {/* Portaled HTML Video & 3D Typography: rendered above Sec2Background (zIndex: 5) for 100% clarity & sharpness */}
        {portalNode && (
          <Html
            transform
            distanceFactor={2}
            position={[0, 0, 0.02]}
            portal={{ current: portalNode }}
          >
            <div
              ref={htmlContainerRef}
              style={{
                width: "960px",
                height: "540px",
                position: "relative",
                pointerEvents: "none",
                display: "none",
                opacity: 0,
                transition: "opacity 0.2s ease",
              }}
            >
              {/* Video Screen Frame */}
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  borderRadius: "30px",
                  border: "3px solid #a78bfa",
                  boxShadow: "0 0 35px rgba(167, 139, 250, 0.45), inset 0 0 15px rgba(167, 139, 250, 0.2)",
                  background: "rgba(8, 2, 18, 0.4)",
                  backdropFilter: "blur(6px)",
                  overflow: "hidden",
                  position: "relative",
                }}
              >
                <video
                  ref={(el) => {
                    if (el) {
                      htmlVideoRef.current = el;
                      el.muted = true;
                      el.defaultMuted = true;
                      el.volume = 0;
                      if (el.paused) el.play().catch(() => { });
                    }
                  }}
                  src={videoSrc}
                  autoPlay
                  loop
                  muted
                  playsInline
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                    opacity: 0.85,
                  }}
                />

                {/* Tactile 35mm Film Grain Texture Overlay */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    opacity: 0.52,
                    mixBlendMode: "overlay",
                    backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23grain)'/%3E%3C/svg%3E")`,
                    backgroundSize: "140px 140px",
                  }}
                />

                {/* Micro Film Grain Pass (Highlights & Contrast) */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    opacity: 0.28,
                    mixBlendMode: "hard-light",
                    backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='fineGrain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.25' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23fineGrain)'/%3E%3C/svg%3E")`,
                    backgroundSize: "95px 95px",
                  }}
                />

                {/* Subtle Cinematic Vignette */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    background: "radial-gradient(circle at center, transparent 60%, rgba(6, 0, 16, 0.5) 100%)",
                  }}
                />
              </div>

              {/* Authentic Billowing Smoke Flare Spreading Broadly Below Screen */}
              <div
                style={{
                  position: "absolute",
                  bottom: "-150px",
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: "2000px",
                  height: "300px",
                  pointerEvents: "none",
                  mixBlendMode: "screen",
                  opacity: 0.95,
                }}
              >
                {/* 1. Ethereal Luminous Core of the Flare */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: `
                      radial-gradient(ellipse 950px 80px at 50% 35%, rgba(255, 255, 255, 0.75) 0%, rgba(233, 213, 255, 0.5) 30%, rgba(168, 85, 247, 0.25) 60%, transparent 90%),
                      radial-gradient(ellipse 1600px 140px at 50% 50%, rgba(192, 132, 252, 0.4) 0%, rgba(126, 34, 206, 0.18) 50%, transparent 85%)
                    `,
                    filter: "blur(22px)",
                  }}
                />

                {/* 2. Textured Billowing Smoke Wisps (Turbulent Organic Fog Flare) */}
                <div
                  style={{
                    position: "absolute",
                    inset: "-15px 0",
                    backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 600 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='wisp'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.015 0.04' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='1 0 0 0 0.9  0 1 0 0 0.75  0 0 1 0 1  0 0 0 1 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23wisp)' opacity='0.8'/%3E%3C/svg%3E")`,
                    backgroundSize: "600px 200px",
                    filter: "blur(14px)",
                    maskImage: "radial-gradient(ellipse 800px 95px at 50% 45%, rgba(0,0,0,1) 20%, rgba(0,0,0,0.5) 60%, transparent 88%)",
                    WebkitMaskImage: "radial-gradient(ellipse 800px 95px at 50% 45%, rgba(0,0,0,1) 20%, rgba(0,0,0,0.5) 60%, transparent 88%)",
                  }}
                />
              </div>

              {/* Service Title & Subtitle Plate (Centered directly to screen, framed cleanly) */}
              <div
                ref={textRef}
                style={{
                  position: "absolute",
                  bottom: "-65px",
                  left: "50%",
                  transform: "translateX(-50%) translateY(20px)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                  width: "100%",
                  maxWidth: "960px",
                  pointerEvents: "none",
                  opacity: 0,
                  transition: "opacity 0.4s ease, transform 0.4s ease",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-outfit, var(--font-montserrat), sans-serif)",
                    fontSize: "92px",
                    fontWeight: "600",
                    letterSpacing: "-0.03em",
                    color: "#ffffff",
                    textShadow: "0 4px 30px rgba(0, 0, 0, 0.95), 0 0 35px rgba(255, 255, 255, 0.25)",
                    lineHeight: 0.95,
                    whiteSpace: "nowrap",
                  }}
                >
                  {track.title}
                </h3>
                <p
                  style={{
                    margin: "12px 0 0 0",
                    fontFamily: "var(--font-outfit, var(--font-montserrat), sans-serif)",
                    fontSize: "22px",
                    fontWeight: "400",
                    letterSpacing: "-0.01em",
                    color: "rgba(255, 255, 255, 0.95)",
                    textShadow: "0 2px 16px rgba(0, 0, 0, 0.95)",
                    lineHeight: 1.2,
                    whiteSpace: "normal",
                    maxWidth: "750px",
                  }}
                >
                  {track.subtitle}
                </p>
              </div>
            </div>
          </Html>
        )}

        {/* Crisp Inner Border */}
        <Line
          name="borderLine"
          points={curvedBorderPoints}
          color="#a78bfa"
          lineWidth={1.5}
          transparent={true}
          opacity={1}
          depthTest={true}
          depthWrite={false}
          renderOrder={999}
        />
      </group>
    </group>
  );
}



/* ────────────────────────────────────────────────────────────────────────── */
/*  Reflective Floor                                                         */
/* ────────────────────────────────────────────────────────────────────────── */
/* ────────────────────────────────────────────────────────────────────────── */
/*  Reflective Floor                                                         */
/* ────────────────────────────────────────────────────────────────────────── */
function TunnelFloor({ isMobile }) {
  const { viewport } = useThree();

  // Generate a wet/imperfect roughness pattern
  const roughnessTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#111"; // Very low roughness base for high reflectivity
    ctx.fillRect(0, 0, size, size);

    // subtle streaks/imperfections with deterministic pseudo-random values
    let seed = 123456789;
    const nextRandom = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${nextRandom() * 0.1})`;
      const w = nextRandom() * 10;
      const h = nextRandom() * 3 + 1;
      ctx.fillRect(nextRandom() * size, nextRandom() * size, w, h);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(12, 12);
    tex.needsUpdate = true;
    return tex;
  }, []);

  // Pre-blurred fallback for mobile
  const mobileTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    const gradient = ctx.createLinearGradient(0, size, 0, 0); // Bottom to top
    gradient.addColorStop(0, "#1a0b2e");
    gradient.addColorStop(0.5, "#4c1d95"); // Fake blurred reflection glow
    gradient.addColorStop(1, "#05000a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  const floorY = FLOOR_Y;

  // Mobile optimization: save battery, no planar reflections
  if (isMobile) {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, floorY, -50]}>
        <planeGeometry args={[100, 200]} />
        <meshBasicMaterial map={mobileTex} fog={true} />
      </mesh>
    );
  }

  return (
    <group position={[0, floorY, -50]}>
      {/* 1. Reflective mirror floor (optimized for 60fps) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[120, 200]} />
        <MeshReflectorMaterial
          blur={[0, 0]}
          resolution={128}
          mixBlur={0}
          mixStrength={3}
          roughness={0.25}
          roughnessMap={roughnessTex}
          depthScale={0.5}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#1a0b2e"
          metalness={0.7}
          mirror={0.7}
        />
      </mesh>
    </group>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Procedural 3D Smoke Flares (Spread Widely Across the Floor)              */
/* ────────────────────────────────────────────────────────────────────────── */
function CorridorSmoke({ isMobile }) {
  const smokeGroupRef = useRef();
  const puffsRef = useRef([]);
  const { camera } = useThree();

  // Wide anamorphic horizontal smoke flare texture with soft feathered falloff & organic cloud billows
  const smokeTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    // 1. Broad horizontal luminous flare base
    const grad = ctx.createRadialGradient(512, 128, 0, 512, 128, 480);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    grad.addColorStop(0.2, "rgba(240, 225, 255, 0.65)");
    grad.addColorStop(0.45, "rgba(200, 160, 255, 0.35)");
    grad.addColorStop(0.75, "rgba(140, 90, 230, 0.12)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);

    // 2. Layered organic smoke billows & wisps (40 soft overlapping cloud puffs)
    for (let i = 0; i < 40; i++) {
      const sx = 120 + ((i * 73) % 784);
      const sy = 60 + ((i * 47) % 136);
      const rx = 80 + ((i * 53) % 140);
      const ry = 25 + ((i * 31) % 45);
      const sGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, rx);
      sGrad.addColorStop(0, i % 2 === 0 ? "rgba(255, 255, 255, 0.22)" : "rgba(235, 215, 255, 0.18)");
      sGrad.addColorStop(0.5, "rgba(195, 145, 250, 0.08)");
      sGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, ((i % 7) - 3) * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  // Compute smoke flare positions — wide, expansive horizontal sheets spread all over the corridor
  const smokeData = useMemo(() => {
    const data = [];
    const screenZs = [-16.25, -27.50, -38.75, -50.00, -61.25];

    // 1. Wide horizontal smoke flares spread directly below each of the 5 screens
    screenZs.forEach((sz, sIdx) => {
      const isLeft = sIdx % 2 !== 0;
      // Centered cleanly under the repositioned screens (+/-2.55)
      const screenX = isLeft ? -2.55 : 2.55;

      // 4 wide, sweeping horizontal flare sheets spread across the lower area below screen
      for (let p = 0; p < 4; p++) {
        const xOffset = ((p % 2) - 0.5) * 2.8;
        const yPos = -2.15 - (p * 0.28); // below screen bottom (-1.35) down towards floor (-3.5)
        const zOffset = ((p % 2) - 0.5) * 2.2;
        data.push({
          x: screenX + xOffset,
          y: yPos,
          z: sz + zOffset,
          scaleX: 18.0 + p * 2.5, // Wide horizontal flare
          scaleY: 3.8 + p * 0.8,
          rot: (p - 1.5) * 0.04,  // gentle tilt
          rotSpeed: 0.02 + p * 0.01,
          driftPhase: p * 1.5,
          color: p % 2 === 0 ? "#ffffff" : "#ede9fe",
          opacity: 0.55 + (p % 2) * 0.15,
        });
      }
    });

    // 2. Wide sweeping rolling floor smoke flares spanning across the entire tunnel
    const flareCount = isMobile ? 10 : 20;
    for (let i = 0; i < flareCount; i++) {
      const z = -8 - (i / flareCount) * 68;
      const x = ((i % 3) - 1) * 1.8; // centered across the tunnel width
      const y = -2.95 - (i % 3) * 0.12; // resting gracefully along the floor
      data.push({
        x,
        y,
        z,
        scaleX: 24.0 + (i % 4) * 3.0, // spans the entire corridor width like a massive flare
        scaleY: 4.2 + (i % 3) * 0.8,
        rot: ((i % 5) - 2) * 0.025,
        rotSpeed: 0.015 + (i % 3) * 0.01,
        driftPhase: i * 0.7,
        color: i % 2 === 0 ? "#ffffff" : "#f5f3ff",
        opacity: 0.45 + (i % 3) * 0.12,
      });
    }

    return data;
  }, [isMobile]);

  useFrame(({ clock }) => {
    if (!smokeGroupRef.current) return;
    const camZ = camera.position.z;
    const isTunnelActive = camZ <= 3.0 && camZ >= -87;
    smokeGroupRef.current.visible = isTunnelActive;
    if (!isTunnelActive) return;

    const t = clock.getElapsedTime();
    puffsRef.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const d = smokeData[idx];
      if (!d) return;
      mesh.rotation.z = d.rot + Math.sin(t * d.rotSpeed + d.driftPhase) * 0.04;
      mesh.position.y = d.y + Math.sin(t * 0.5 + d.driftPhase) * 0.08;
      mesh.position.x = d.x + Math.cos(t * 0.3 + d.driftPhase) * 0.25;
      const pulseX = 1 + Math.sin(t * 0.4 + d.driftPhase) * 0.05;
      const pulseY = 1 + Math.cos(t * 0.4 + d.driftPhase) * 0.05;
      mesh.scale.set(d.scaleX * pulseX, d.scaleY * pulseY, 1);
    });
  });

  if (!smokeTex) return null;

  return (
    <group ref={smokeGroupRef} visible={false}>
      {smokeData.map((d, i) => (
        <mesh
          key={`smoke_flare_${i}`}
          ref={(el) => (puffsRef.current[i] = el)}
          position={[d.x, d.y, d.z]}
          scale={[d.scaleX, d.scaleY, 1]}
          renderOrder={995}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={smokeTex}
            transparent={true}
            opacity={d.opacity}
            color={d.color}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Nested Tunnel (Replaces VideoFrames)                                     */
/* ────────────────────────────────────────────────────────────────────────── */
export default function VideoFrames({ isMobile }) {
  const groupRef = useRef();
  const { camera } = useThree();

  useFrame(() => {
    if (!groupRef.current) return;
    const camZ = camera.position.z;
    // Tunnel transitions in as camera exits logo (camZ <= 3.0) and stays active through Section 2 (camZ >= -87)
    const isTunnelActive = camZ <= 3.0 && camZ >= -87;
    groupRef.current.visible = isTunnelActive;
  });

  // Calculate positions for frames
  const frameZs = useMemo(() => {
    const zs = [];
    const step = (END_Z - START_Z) / (NUM_FRAMES - 1);
    for (let i = 0; i < NUM_FRAMES; i++) {
      zs.push(START_Z + step * i);
    }
    return zs;
  }, []);

  return (
    <group ref={groupRef} visible={false}>
      {/* 1. Reflective Polished Floor */}
      <TunnelFloor isMobile={isMobile} />

      {/* 1.5 Volumetric Smoke & Fog Atmosphere */}
      <CorridorSmoke isMobile={isMobile} />

      {/* 2. Concentric Neon Wireframes (Excluding the last one) */}
      {frameZs.slice(0, -1).map((z, i) => (
        <TunnelFrame key={i} z={z} />
      ))}

      {/* 2.5 Dynamic Video Portals placed at every 3rd frame (5 portals) */}
      {frameZs.map((z, i) => {
        if (i !== 0 && i !== frameZs.length - 1 && i % 3 === 0 && i <= 15) {
          const portalIdx = i / 3; // 1, 2, 3, 4, 5
          const videoSrc = `/videos/${portalIdx}.mp4`;
          return (
            <VideoPortal
              key={`vp_${i}`}
              z={z}
              portalIndex={portalIdx}
              videoSrc={videoSrc}
            />
          );
        }
        return null;
      })}
    </group>
  );
}
