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
import { useQuality, getQuality, setQuality } from "@/lib/quality";
import VideoFrames from "./VideoFrames";

gsap.registerPlugin(ScrollTrigger);

/* ── Tuneable constants ── */
const BASE_FOV = 50;              // vertical field of view on landscape screens
const CAMERA_START_Z = 20;        // Section 1 start
// The five video screens sit zig-zag in the tunnel; the camera stops dead in
// front of each one in turn.
const SCREEN_ZS = [-16.25, -27.5, -38.75, -50, -61.25];
const SCREEN_XS = [2.55, -2.55, 2.55, -2.55, 2.55];
const SCREEN_DIST = 7;            // how close the camera stands to the active screen
const screenCamZ = (i) => SCREEN_ZS[i] + SCREEN_DIST;
const CAMERA_LOGO_END_Z = screenCamZ(0); // Section 1 end = directly in front of Screen 1
const CAMERA_NEBULA_END_Z = -87;  // Section 2 end (fly through nebula)
// Share of the screens section (#nebula, 425vh) used by the five screen stops, i.e. 400vh,
// 100vh each. The rest (25vh) is the short exit flight after the last screen.
const NEBULA_STOP_END = 16 / 17;
const CAMERA_FINALE_Z = -97;      // Section 4 end (camera decelerates to here)
const CAMERA_FINALE_TILT = 0.15;  // Upward tilt in radians at finale

/* ── Intro logo ── */
const LOGO_URL = "/kanavu.svg";
const LOGO_SIZE = 11;                   // widest side in world units (desktop)
const LOGO_Z = -3;                      // set back from the camera's starting view
const LOGO_DEPTH = 0.9;                 // extrusion depth in world units
const LOGO_FOCUS = [1680, 2650];        // SVG point the camera flies through (the gap under the K)
const DIVE_END = 0.72;                  // hero progress at which the camera reaches the logo

/**
 * Hero camera path. The distance to the logo shrinks by the same ratio for
 * every bit of scroll, so the logo grows at a steady pace instead of rushing
 * at the end. The camera then eases on to the first video screen.
 */
function heroCameraZ(progress) {
  const startDist = CAMERA_START_Z - LOGO_Z;
  if (progress < DIVE_END) {
    return LOGO_Z + Math.pow(startDist, 1 - progress / DIVE_END);
  }
  // Speeds up gently out of the dive, then keeps the same pace as the glide
  // between the screens, so arriving at the first screen is not a stop-and-go.
  const t = (progress - DIVE_END) / (1 - DIVE_END);
  return THREE.MathUtils.lerp(LOGO_Z + 1, CAMERA_LOGO_END_Z, 0.4 * t + 0.6 * t * t);
}

/** Sideways position at the end of the hero: slide in line with Screen 1 after the logo. */
function heroCameraX(progress) {
  const t = (progress - DIVE_END) / (1 - DIVE_END);
  return SCREEN_XS[0] * THREE.MathUtils.smoothstep(t, 0.3, 1);
}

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

const LOGO_FACE = new THREE.Color("#f4f4f4");     // looks white, stays under the bloom threshold
const LOGO_SIDE_FRONT = new THREE.Color("#d4d4d8");
const LOGO_SIDE_BACK = new THREE.Color("#52525b");

/**
 * Extrude the SVG into one geometry. Caps and walls get their own vertex
 * colours, so the depth reads clearly without depending on scene lights.
 */
function buildLogo(svgData) {
  const shapes = svgData.paths.flatMap((path) => SVGLoader.createShapes(path));

  const box = new THREE.Box2();
  shapes.forEach((shape) => shape.getPoints().forEach((p) => box.expandByPoint(p)));
  const center = box.getCenter(new THREE.Vector2());
  const size = box.getSize(new THREE.Vector2());
  const unit = Math.max(size.x, size.y) || 1;   // SVG units across the logo
  const s = 1 / unit;                           // normalise to 1 world unit

  const depth = (LOGO_DEPTH / LOGO_SIZE) * unit;
  const bevel = unit * 0.0016;

  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth,
    curveSegments: 1,
    bevelEnabled: true,
    bevelThickness: bevel * 2,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  });

  // Centre, flip SVG's top-down Y, and put the front face just ahead of z = 0
  geometry.translate(-center.x, -center.y, -depth / 2);
  geometry.rotateX(Math.PI);                    // a rotation keeps the winding correct
  geometry.scale(s, s, s);
  geometry.computeVertexNormals();

  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const halfDepth = (depth * s) / 2;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (normal.getZ(i) > 0.9) {
      c.copy(LOGO_FACE);
    } else {
      const t = THREE.MathUtils.clamp((halfDepth - pos.getZ(i)) / (halfDepth * 2), 0, 1);
      const light = 0.75 + 0.35 * Math.max(0, normal.getY(i)) - 0.2 * Math.max(0, normal.getX(i));
      c.copy(LOGO_SIDE_FRONT).lerp(LOGO_SIDE_BACK, t).multiplyScalar(light);
    }
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  // Crisp rim around the front face
  const rim = [];
  const front = halfDepth + bevel * 2 * s + 0.0004;
  shapes.forEach((shape) => {
    [shape, ...shape.holes].forEach((loop) => {
      const pts = loop.getPoints(1);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        rim.push(
          (p.x - center.x) * s, -(p.y - center.y) * s, front,
          (q.x - center.x) * s, -(q.y - center.y) * s, front,
        );
      }
    });
  });
  const rimGeometry = new THREE.BufferGeometry();
  rimGeometry.setAttribute("position", new THREE.Float32BufferAttribute(rim, 3));

  const focus = new THREE.Vector2(
    (LOGO_FOCUS[0] - center.x) * s,
    -(LOGO_FOCUS[1] - center.y) * s,
  );

  return { geometry, rimGeometry, focus };
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  LogoMesh — extruded 3D logo that the camera dives into on scroll         */
/* ────────────────────────────────────────────────────────────────────────── */
function LogoMesh() {
  const svgData = useLoader(SVGLoader, LOGO_URL);
  const groupRef = useRef();
  const tiltRef = useRef();
  const faceMat = useRef();
  const rimMat = useRef();
  const pointer = useRef({ x: 0, y: 0 });

  const { geometry, rimGeometry, focus } = useMemo(() => buildLogo(svgData), [svgData]);

  useEffect(() => () => {
    geometry.dispose();
    rimGeometry.dispose();
  }, [geometry, rimGeometry]);

  // The canvas sits behind the page content, so listen on the window
  useEffect(() => {
    const onMove = (e) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame(({ camera, clock }, delta) => {
    const group = groupRef.current;
    const tilt = tiltRef.current;
    if (!group || !tilt) return;

    // Everything follows the camera, so it stays in step with the scroll
    const dist = camera.position.z - LOGO_Z;
    group.visible = dist > -LOGO_DEPTH;        // until the camera is out the back
    if (!group.visible) return;

    // Measured by how much the logo has grown, so the slide matches the zoom
    const startDist = CAMERA_START_Z - LOGO_Z;
    const p = THREE.MathUtils.clamp(Math.log(startDist / Math.max(dist, 0.01)) / Math.log(startDist), 0, 1);
    const dive = THREE.MathUtils.smoothstep(p, 0, 0.75);
    // Glide the gap to screen centre without ever drifting away from it first
    const slide = 1 - (1 - dive) * Math.min(1, dist / startDist);

    // Fit narrow screens, then slide the focus point onto the camera axis
    const viewWidth =
      2 * Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2)) * (CAMERA_START_Z - LOGO_Z) * camera.aspect;
    const size = Math.min(LOGO_SIZE, viewWidth * 0.92);
    group.scale.setScalar(size);
    group.position.set(-focus.x * size * slide, -focus.y * size * slide, LOGO_Z);

    // Idle sway + pointer parallax reveal the depth; straightens during the dive
    const calm = 1 - dive;
    const ease = 1 - Math.exp(-4 * delta);
    const t = clock.elapsedTime;
    const rotY = (pointer.current.x * 0.28 + Math.sin(t * 0.45) * 0.12) * calm;
    const rotX = (pointer.current.y * 0.16 + Math.sin(t * 0.3) * 0.03) * calm;
    tilt.rotation.y += (rotY - tilt.rotation.y) * ease;
    tilt.rotation.x += (rotX - tilt.rotation.x) * ease;

    // Once inside the gap, fade the logo away into the background
    const opacity = THREE.MathUtils.smoothstep(dist, 1.0, 2.4);
    faceMat.current.opacity = opacity;
    rimMat.current.opacity = opacity;
  });

  return (
    <group ref={groupRef}>
      <group ref={tiltRef}>
        <mesh geometry={geometry}>
          <meshBasicMaterial ref={faceMat} vertexColors transparent toneMapped={false} fog={false} />
        </mesh>
        <lineSegments geometry={rimGeometry}>
          <lineBasicMaterial ref={rimMat} transparent color="#f4f4f5" toneMapped={false} fog={false} />
        </lineSegments>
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
  const smoothX = useRef(0);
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
    let targetX = 0;
    let targetY = 0;
    let targetRotX = 0;
    let targetColor = colorNavy;

    if (hp < 1) {
      // Section 1: fly through logo directly into position in front of Screen 1
      targetZ = heroCameraZ(hp);
      targetX = heroCameraX(hp);
    } else if (np < 1) {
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
    // less sideways and the video screens spill off both edges. Past the logo, widen the field of
    // view until the sideways view equals a square screen's. Landscape screens are untouched.
    const fovFit = THREE.MathUtils.smoothstep(-smoothZ.current, 0, 3); // 0 at the logo, 1 once through it
    const narrow = Math.max(1, 1 / camera.aspect);
    const baseTan = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2));
    const fittedFov = THREE.MathUtils.radToDeg(2 * Math.atan(baseTan * narrow));
    const nextFov = THREE.MathUtils.lerp(BASE_FOV, fittedFov, fovFit);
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
      <fog attach="fog" args={["#1a0b2e", 10, 80]} />

      {/* Camera rig — handles Section 1 + Section 2 + Finale */}
      <CameraRig />
      <QualityMonitor />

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
  const quality = useQuality();

  return (
    <>
      <Canvas
        camera={{
          position: [0, 0, CAMERA_START_Z],
          fov: BASE_FOV,
          near: 0.01,
          far: 2000,
        }}
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
        dpr={quality >= 2 ? [0.85, 1] : quality >= 1 ? [1, 1] : [1, 1.5]}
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
