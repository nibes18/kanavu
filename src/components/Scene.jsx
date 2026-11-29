"use client";

import { Suspense, useRef, useMemo, useEffect, useState } from "react";
import { Canvas, useFrame, useThree, useLoader } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import useIsMobile from "@/hooks/useMobile";
import VideoFrames from "./VideoFrames";

gsap.registerPlugin(ScrollTrigger);

/* ── Tuneable constants ── */
const CAMERA_START_Z = 20;        // Section 1 start
const CAMERA_LOGO_END_Z = -8.0;   // Section 1 end = directly in front of Screen 1 at comfortable distance (dist = 8.25)
const CAMERA_NEBULA_END_Z = -87;  // Section 2 end (fly through nebula)
const CAMERA_FINALE_Z = -97;      // Section 4 end (camera decelerates to here)
const CAMERA_FINALE_TILT = 0.15;  // Upward tilt in radians at finale
const LOGO_MAX_SCALE = 100;
const FADE_START = 0.6;           // progress value at which logo opacity fade begins
const LOGO_FIT_SIZE = 5;          // normalised size in world units
const EXTRUDE_DEPTH = 2;
const ACCENT = "#a78bfa";

/**
 * If the SVG fill colour is too dark (near-black), swap it
 * for a visible accent so the logo shows up against the dark bg.
 */
function resolveColor(rawFill) {
  if (!rawFill || rawFill.toLowerCase() === "none") return new THREE.Color(ACCENT);
  try {
    const c = new THREE.Color().setStyle(rawFill);
    if (c.r + c.g + c.b < 0.15) return new THREE.Color(ACCENT);
    return c;
  } catch {
    return new THREE.Color(ACCENT);
  }
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  LogoMesh — loads an SVG, builds extruded meshes, animates on scroll     */
/* ────────────────────────────────────────────────────────────────────────── */
function LogoMesh() {
  const svgData = useLoader(SVGLoader, "/logo.svg");
  const wrapperRef = useRef();
  const innerRef = useRef();
  const scrollProgress = useRef(0);
  const baseScale = useRef(1);
  const isReady = useRef(false);

  /* ── Build Three.js geometries from SVG paths ── */
  const meshData = useMemo(() => {
    const items = [];

    svgData.paths.forEach((path) => {
      const style = path.userData?.style;
      const color = resolveColor(style?.fill);
      const opacity = parseFloat(style?.fillOpacity ?? 1);

      const shapes = SVGLoader.createShapes(path);
      shapes.forEach((shape) => {
        const geometry = new THREE.ExtrudeGeometry(shape, {
          depth: EXTRUDE_DEPTH,
          bevelEnabled: true,
          bevelThickness: 0.4,
          bevelSize: 0.2,
          bevelSegments: 2,
        });
        items.push({ geometry, color, opacity });
      });
    });

    return items;
  }, [svgData]);

  /* ── Centre the logo at the origin & normalise its scale ── */
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const inner = innerRef.current;
    if (!wrapper || !inner || meshData.length === 0) return;

    // Reset to identity so the bounding-box maths is clean
    wrapper.scale.set(1, 1, 1);
    wrapper.position.set(0, 0, 0);
    inner.position.set(0, 0, 0);

    // Raw bounding box in SVG coordinate space
    const box = new THREE.Box3().setFromObject(wrapper);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    // Shift inner group so the logo's centre sits at local origin
    inner.position.set(-center.x, -center.y, -center.z);

    // Flip SVG Y-axis (SVG Y is top-down) + normalise into LOGO_FIT_SIZE
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const s = LOGO_FIT_SIZE / maxDim;
    wrapper.scale.set(s, -s, s); // -Y = flip
    baseScale.current = s;
    isReady.current = true;
  }, [meshData]);

  /* ── Wire GSAP ScrollTrigger → progress ref (Section 1 only) ── */
  useEffect(() => {
    let trigger = null;
    const rafId = requestAnimationFrame(() => {
      const heroEl = document.getElementById("hero");
      if (!heroEl) return;

      trigger = ScrollTrigger.create({
        trigger: heroEl,
        start: "top top",
        end: "bottom top",
        onUpdate: (self) => {
          scrollProgress.current = self.progress;
        },
      });
    });

    return () => {
      cancelAnimationFrame(rafId);
      trigger?.kill();
    };
  }, []);

  /* ── Per-frame animation driven by scroll (logo scale + fade) ── */
  const lastOpacity = useRef(1);
  useFrame(() => {
    const p = scrollProgress.current;
    const wrapper = wrapperRef.current;
    if (!wrapper || !isReady.current) return;

    // Logo: scale from 1× → LOGO_MAX_SCALE×
    const s = baseScale.current;
    const factor = 1 + p * (LOGO_MAX_SCALE - 1);
    wrapper.scale.set(s * factor, -s * factor, s * factor);

    // Logo: fade opacity once we've passed FADE_START
    const opacity =
      p > FADE_START
        ? THREE.MathUtils.clamp(
          1 - (p - FADE_START) / (1 - FADE_START),
          0,
          1,
        )
        : 1;

    // Only traverse if opacity actually changed
    if (Math.abs(opacity - lastOpacity.current) > 0.005) {
      lastOpacity.current = opacity;
      wrapper.traverse((child) => {
        if (child.isMesh && child.material) {
          child.material.opacity = opacity;
        }
      });
    }
  });

  return (
    <group ref={wrapperRef}>
      <group ref={innerRef}>
        {meshData.map(({ geometry, color, opacity }, i) => (
          <mesh key={i} geometry={geometry}>
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={0.2}
              transparent
              opacity={opacity}
              side={THREE.DoubleSide}
              metalness={0.5}
              roughness={0.3}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  CameraRig — chains Section 1 + Section 2 + Finale camera movement      */
/* ────────────────────────────────────────────────────────────────────────── */
function CameraRig() {
  const { camera, scene, gl } = useThree();
  const heroProgress = useRef(0);
  const nebulaProgress = useRef(0);
  const finaleProgress = useRef(0);

  // Smoothed values for damping
  const smoothZ = useRef(CAMERA_START_Z);
  const smoothY = useRef(0);
  const smoothRotX = useRef(0);

  const colorNavy = useMemo(() => new THREE.Color("#1a0b2e"), []);
  const colorBlack = useMemo(() => new THREE.Color("#000000"), []);
  // Pre-allocated temp color to avoid .clone() allocation every frame
  const tempColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const heroEl = document.getElementById("hero");
      const nebulaEl = document.getElementById("nebula");
      const finaleEl = document.getElementById("finale");

      const triggers = [];

      if (heroEl) {
        triggers.push(
          ScrollTrigger.create({
            trigger: heroEl,
            start: "top top",
            end: "bottom top",
            onUpdate: (self) => {
              heroProgress.current = self.progress;
            },
          })
        );
      }

      if (nebulaEl) {
        triggers.push(
          ScrollTrigger.create({
            trigger: nebulaEl,
            start: "top top",
            end: "bottom top",
            snap: {
              snapTo: [0.0, 0.2, 0.4, 0.6, 0.8, 1.0],
              duration: { min: 0.5, max: 0.9 },
              delay: 0.05,
              ease: "power2.out",
            },
            onUpdate: (self) => {
              nebulaProgress.current = self.progress;
            },
          })
        );
      }

      if (finaleEl) {
        triggers.push(
          ScrollTrigger.create({
            trigger: finaleEl,
            start: "top top",
            end: "bottom bottom",
            scrub: 2, // Weighted inertia — feels like camera has mass
            onUpdate: (self) => {
              finaleProgress.current = self.progress;
            },
          })
        );
      }

      // Store for cleanup
      camera.__triggers = triggers;
    });

    return () => {
      cancelAnimationFrame(rafId);
      camera.__triggers?.forEach((t) => t.kill());
    };
  }, [camera]);

  useFrame((_, delta) => {
    const hp = heroProgress.current;
    const np = nebulaProgress.current;
    const fp = finaleProgress.current;

    let targetZ = CAMERA_START_Z;
    let targetY = 0;
    let targetRotX = 0;
    let targetColor = colorNavy;

    if (hp < 1) {
      // Section 1: fly through logo directly into position in front of Screen 1
      targetZ = THREE.MathUtils.lerp(CAMERA_START_Z, CAMERA_LOGO_END_Z, hp);
    } else if (np < 1) {
      // Section 2: step through the 5 video screens evenly spaced at np = 0.0, 0.2, 0.4, 0.6, 0.8
      if (np <= 0.8) {
        // Linear progression between the 5 screens at comfortable framing distance (dist = 8.25):
        // Screen 1: z = -8.00 (screen at -16.25, dist = 8.25)
        // Screen 2: z = -19.25 (screen at -27.50, dist = 8.25)
        // Screen 3: z = -30.50 (screen at -38.75, dist = 8.25)
        // Screen 4: z = -41.75 (screen at -50.00, dist = 8.25)
        // Screen 5: z = -53.00 (screen at -61.25, dist = 8.25)
        targetZ = -8.00 - (np / 0.8) * 45.00;
      } else {
        // Exit corridor: from Screen 5 (-53.00) to Finale entrance (-87.00)
        const exitT = (np - 0.8) / 0.2;
        targetZ = THREE.MathUtils.lerp(-53.00, CAMERA_NEBULA_END_Z, exitT);
      }
    } else {
      // Section 4 (Finale): decelerate into open space, purely fading into darkness
      // Use easeOutCubic for natural deceleration
      const easedP = 1 - Math.pow(1 - fp, 3);
      targetZ = THREE.MathUtils.lerp(CAMERA_NEBULA_END_Z, CAMERA_FINALE_Z, easedP);

      
      // Interpolate background transitioning to completely pitch black
      targetColor = tempColor.copy(colorNavy).lerp(colorBlack, easedP);
    }

    // Responsive damping (tight response synced with Lenis)
    const dampFactor = 1 - Math.exp(-18 * delta);
    smoothZ.current = THREE.MathUtils.lerp(smoothZ.current, targetZ, dampFactor);
    smoothY.current = THREE.MathUtils.lerp(smoothY.current, targetY, dampFactor);
    smoothRotX.current = THREE.MathUtils.lerp(smoothRotX.current, targetRotX, dampFactor);

    // eslint-disable-next-line react-hooks/immutability
    camera.position.z = smoothZ.current;
    camera.position.y = smoothY.current;
    camera.rotation.x = smoothRotX.current;

    // Apply color transition to WebGL and Fog
    if (scene.fog) {
      scene.fog.color.copy(targetColor);
    }
    gl.setClearColor(targetColor, 1);
  });

  return null;
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Dual Star Layers                                                         */
/* ────────────────────────────────────────────────────────────────────────── */
function StarLayers({ isMobile }) {
  const distantDepth = isMobile ? 30 : 60;
  const sparkleDepth = isMobile ? 25 : 50;

  return (
    <>
      {/* Layer 1 — small, distant stars (optimized count) */}
      <Stars
        radius={300}
        depth={distantDepth}
        count={isMobile ? 1000 : 1800}
        factor={3}
        saturation={0}
        fade
        speed={0.3}
      />

      {/* Layer 2 — larger, glowing sparkle stars */}
      <Stars
        radius={200}
        depth={sparkleDepth}
        count={isMobile ? 150 : 300}
        factor={8}
        saturation={0.6}
        fade
        speed={0.2}
      />
    </>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Post-processing (desktop only)                                           */
/* ────────────────────────────────────────────────────────────────────────── */
function PostProcessing() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom
        intensity={1.2}
        luminanceThreshold={0.75}
        luminanceSmoothing={0.4}
        mipmapBlur
      />
    </EffectComposer>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Full scene composition                                                   */
/* ────────────────────────────────────────────────────────────────────────── */
function SceneContent() {
  const isMobile = useIsMobile();

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 10]} intensity={1.2} color="#c4b5fd" />
      <pointLight position={[-8, -5, 5]} intensity={0.6} color="#6d28d9" />
      {/* Additional purple point light to illuminate nebula clouds */}
      <pointLight position={[0, 0, -25]} intensity={0.8} color="#8b5cf6" distance={60} />
      {/* Finale area light — illuminates the open space at the end */}
      <pointLight position={[0, 5, -60]} intensity={0.6} color="#a78bfa" distance={40} />

      {/* Fog for depth — extended far plane so finale isn't clipped */}
      <fog attach="fog" args={["#1a0b2e", 10, 80]} />

      {/* Camera rig — handles Section 1 + Section 2 + Finale */}
      <CameraRig />

      {/* Dual star layers */}
      <StarLayers isMobile={isMobile} />

      {/* SVG Logo — wrapped in Suspense while SVGLoader fetches the file */}
      <Suspense fallback={null}>
        <LogoMesh />
      </Suspense>



      {/* Video frames floating in the nebula tunnel */}
      <Suspense fallback={null}>
        <VideoFrames isMobile={isMobile} />
      </Suspense>



      {/* Bloom post-processing (desktop only) — stays active through finale */}
      {!isMobile && <PostProcessing />}
    </>
  );
}

export default function Scene() {
  const isMobile = useIsMobile();

  return (
    <>
      <Canvas
        camera={{
          position: [0, 0, CAMERA_START_Z],
          fov: 50,
          near: 0.01,
          far: 2000,
        }}
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        dpr={[1, 1.5]}
        style={{ background: "#1a0b2e" }}
        onCreated={({ gl }) => {
          gl.setClearColor("#1a0b2e", 1);
        }}
      >
        <SceneContent />
      </Canvas>


    </>
  );
}
