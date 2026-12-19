"use client";

import { Suspense, useRef, useMemo, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import useIsMobile from "@/hooks/useMobile";
import { useQuality, getQuality, setQuality } from "@/lib/quality";
import VideoFrames from "./VideoFrames";

gsap.registerPlugin(ScrollTrigger);

/* ── Tuneable constants ── */
const BASE_FOV = 50;              // vertical field of view on landscape screens
// The five video screens sit zig-zag in the tunnel; the camera stops dead in
// front of each one in turn.
const SCREEN_ZS = [-16.25, -27.5, -38.75, -50, -61.25];
const SCREEN_XS = [2.55, -2.55, 2.55, -2.55, 2.55];
const SCREEN_DIST = 7;            // how close the camera stands to the active screen
const FIRST_SCREEN_BACK = 1.4;    // extra distance for the opening view
const screenCamZ = (i) => SCREEN_ZS[i] + SCREEN_DIST + (i === 0 ? FIRST_SCREEN_BACK : 0);
const CAMERA_START_Z = screenCamZ(0);    // the page opens directly in front of Screen 1
const CAMERA_NEBULA_END_Z = -87;  // Section 2 end (fly through nebula)
// Share of the screens section (#nebula, 425vh) used by the five screen stops, i.e. 400vh,
// 100vh each. The rest (25vh) is the short exit flight after the last screen.
const NEBULA_STOP_END = 16 / 17;
const CAMERA_FINALE_Z = -97;      // Section 4 end (camera decelerates to here)
const CAMERA_FINALE_TILT = 0.15;  // Upward tilt in radians at finale

/** Tunnel position (0 to 1 over Section 2): stop in front of each screen, then leave. */
function tunnelCamera(np) {
  if (np <= NEBULA_STOP_END) {
    const f = (np / NEBULA_STOP_END) * (SCREEN_ZS.length - 1);
    const k = Math.min(SCREEN_ZS.length - 2, Math.floor(f));
    const u = f - k;
    // Sidestep to the next screen early, so the camera passes beside the one it leaves
    const ease = THREE.MathUtils.smoothstep(u, 0, 0.7);
    return {
      z: THREE.MathUtils.lerp(screenCamZ(k), screenCamZ(k + 1), u),
      x: THREE.MathUtils.lerp(SCREEN_XS[k], SCREEN_XS[k + 1], ease),
    };
  }
  const exitT = (np - NEBULA_STOP_END) / (1 - NEBULA_STOP_END);
  const last = SCREEN_ZS.length - 1;
  return {
    z: THREE.MathUtils.lerp(screenCamZ(last), CAMERA_NEBULA_END_Z, exitT),
    x: SCREEN_XS[last] * (1 - THREE.MathUtils.smoothstep(exitT, 0, 0.2)),
  };
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  CameraRig — chains the screen tunnel + Finale camera movement      */
/* ────────────────────────────────────────────────────────────────────────── */
function CameraRig() {
  const { camera, scene, gl } = useThree();
  const nebulaProgress = useRef(0);
  const finaleProgress = useRef(0);

  // Smoothed values for damping
  const smoothZ = useRef(CAMERA_START_Z);
  const smoothX = useRef(SCREEN_XS[0]);
  const smoothY = useRef(0);
  const smoothRotX = useRef(0);

  const colorNavy = useMemo(() => new THREE.Color("#05030d"), []);
  const colorBlack = useMemo(() => new THREE.Color("#000000"), []);
  // Pre-allocated temp color to avoid .clone() allocation every frame
  const tempColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const nebulaEl = document.getElementById("nebula");
      const finaleEl = document.getElementById("finale");

      const triggers = [];

      if (nebulaEl) {
        triggers.push(
          ScrollTrigger.create({
            trigger: nebulaEl,
            start: "top top",
            end: "bottom top",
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
    const np = nebulaProgress.current;
    const fp = finaleProgress.current;

    let targetZ = CAMERA_START_Z;
    let targetX = 0;
    let targetY = 0;
    let targetRotX = 0;
    let targetColor = colorNavy;

    if (np < 1) {
      // Section 2: stop in front of each of the 5 screens in turn
      // (np = 0, 0.2, 0.4, 0.6, 0.8), then leave through the tunnel's end
      const stop = tunnelCamera(np);
      targetZ = stop.z;
      targetX = stop.x;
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
    smoothX.current = THREE.MathUtils.lerp(smoothX.current, targetX, dampFactor);
    smoothY.current = THREE.MathUtils.lerp(smoothY.current, targetY, dampFactor);
    smoothRotX.current = THREE.MathUtils.lerp(smoothRotX.current, targetRotX, dampFactor);

    // eslint-disable-next-line react-hooks/immutability
    camera.position.z = smoothZ.current;
    camera.position.x = smoothX.current;
    camera.position.y = smoothY.current;
    camera.rotation.x = smoothRotX.current;

    // Portrait / narrow screens: the field of view is vertical, so a tall narrow screen sees much
    // less sideways and the video screens spill off both edges. Widen the field of
    // view until the sideways view equals a square screen's. Landscape screens are untouched.
    const narrow = Math.max(1, 1 / camera.aspect);
    const baseTan = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2));
    const fittedFov = THREE.MathUtils.radToDeg(2 * Math.atan(baseTan * narrow));
    const nextFov = fittedFov;
    if (Math.abs(camera.fov - nextFov) > 0.01) {
      // eslint-disable-next-line react-hooks/immutability
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }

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
  const quality = useQuality();
  if (quality >= 2) return null; // lightest level: no bloom pass
  return (
    <EffectComposer multisampling={quality >= 1 ? 0 : 2}>
      <Bloom
        intensity={1.2}
        luminanceThreshold={0.95}
        luminanceSmoothing={0.4}
        mipmapBlur
      />
    </EffectComposer>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Automatic quality: if the frame rate stays low, step the look down a level */
/* ────────────────────────────────────────────────────────────────────────── */
function QualityMonitor() {
  const state = useRef({ t: 0, n: 0, bad: 0, wait: 6, locked: false });

  useEffect(() => {
    // Weak hardware starts one level lighter straight away
    const cores = navigator.hardwareConcurrency || 8;
    const mem = navigator.deviceMemory || 8;
    if ((cores <= 4 || mem <= 4) && getQuality() < 1) setQuality(1);
    // ?quality=0|1|2 forces a level (for testing) and turns the automatic step-down off
    const forced = new URLSearchParams(window.location.search).get("quality");
    if (forced !== null && ["0", "1", "2"].includes(forced)) {
      state.current.locked = true;
      setQuality(Number(forced));
    }
  }, []);

  useFrame((_, dt) => {
    const s = state.current;
    if (s.locked) return;
    if (document.hidden || dt > 0.5) { s.t = 0; s.n = 0; return; } // ignore tab switches / stalls
    if (s.wait > 0) { s.wait -= dt; s.t = 0; s.n = 0; return; }    // let loading settle first
    s.t += dt;
    s.n += 1;
    if (s.t < 1.5) return;
    const fps = s.n / s.t;
    s.t = 0;
    s.n = 0;
    s.bad = fps < 35 ? s.bad + 1 : 0;
    if (s.bad >= 3 && getQuality() < 2) {
      setQuality(getQuality() + 1);
      s.bad = 0;
      s.wait = 3;
    }
  });

  return null;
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
      <fog attach="fog" args={["#05030d", 10, 80]} />

      {/* Camera rig — handles the screen tunnel + Finale */}
      <CameraRig />
      <QualityMonitor />

      {/* Dual star layers */}
      <StarLayers isMobile={isMobile} />

      {/* Video frames floating in the nebula tunnel */}
      <Suspense fallback={null}>
        <VideoFrames isMobile={isMobile} />
      </Suspense>



      {/* Bloom post-processing (desktop only) — stays active through finale */}
      {!isMobile && <PostProcessing />}
    </>
  );
}

export default function Scene({ active = true }) {
  const isMobile = useIsMobile();
  const quality = useQuality();

  return (
    <>
      <Canvas
        frameloop={active ? "always" : "never"} // no drawing while hidden
        camera={{
          position: [SCREEN_XS[0], 0, CAMERA_START_Z],
          rotation: [0, 0, 0], // face down the tunnel (otherwise R3F turns it to look at the origin)
          fov: BASE_FOV,
          near: 0.01,
          far: 2000,
        }}
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
        dpr={quality >= 2 ? [0.85, 1] : quality >= 1 ? [1, 1] : [1, 1.5]}
        style={{ background: "#05030d" }}
        onCreated={({ gl }) => {
          gl.setClearColor("#05030d", 1);
        }}
      >
        <SceneContent />
      </Canvas>


    </>
  );
}
