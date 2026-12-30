'use client';

import React, { useRef, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import * as THREE from 'three';
import { useTheme } from 'next-themes';
import { Playfair_Display, Inter } from 'next/font/google';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const playfair = Playfair_Display({ weight: '700', subsets: ['latin'] });
const inter = Inter({ weight: '400', subsets: ['latin'] });

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

// --- Main Hero Component ---
export function WovenLightHero() {
  const headline = 'Great products aren\'t magic — just one solid feature at a time.';
  const reduceMotion = useReducedMotion();

  // Start visible so content is always readable before/without JS.
  // Animate from slight offset → final so there's still motion on hydration.
  const enterFrom = reduceMotion ? 0 : 16;
  const duration = reduceMotion ? 0 : 0.7;
  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    // Inline style guarantees the layout even if a CSS chunk is blocked/delayed.
    <div
      className="relative overflow-hidden bg-black dark:bg-white"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        width: '100%',
      }}
    >
      <WovenCanvas />
      <HeroNav />
      {/* z-10 keeps content above the canvas; text-center aligns lines */}
      <div className="relative z-10 px-4 text-center" style={{ position: 'relative', zIndex: 10, padding: '0 1rem', textAlign: 'center' }}>
        <motion.h1
          className={`text-6xl text-white dark:text-slate-900 md:text-8xl ${playfair.className}`}
          style={{ textShadow: '0 0 50px rgba(255, 255, 255, 0.3)' }}
          initial={{ opacity: 1, y: enterFrom }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration, ease }}
        >
          {headline}
        </motion.h1>
        <motion.p
          className={`mx-auto mt-6 max-w-xl text-lg text-slate-300 dark:text-slate-600 ${inter.className}`}
          initial={{ opacity: 1, y: enterFrom }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration, ease, delay: reduceMotion ? 0 : 0.1 }}
        >
          If it works on your machine, that counts as a feature, not a bug.
        </motion.p>
        <motion.div
          className="mt-10"
          initial={{ opacity: 1, y: enterFrom }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration, ease, delay: reduceMotion ? 0 : 0.18 }}
        >
          <a
            href="/api/auth/google"
            className={`inline-flex items-center justify-center gap-3 rounded-full border-2 border-white/20 bg-white/10 px-8 py-3 font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/20 dark:border-slate-800/20 dark:bg-slate-800/5 dark:text-slate-800 dark:hover:bg-slate-800/10 ${inter.className}`}
            style={{
              // Layout only — colors come from className so they adapt to light/dark mode.
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.75rem',
              borderRadius: '9999px',
              padding: '0.75rem 2rem',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            <GoogleMark className="h-5 w-5 shrink-0" />
            Sign in with Google
          </a>
        </motion.div>
      </div>
    </div>
  );
}

// --- Navigation Component ---
function HeroNav() {
  const reduceMotion = useReducedMotion();

  return (
    <motion.nav
      // Start fully visible (opacity:1) so the nav is always shown even without JS.
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }
      }
      className="absolute left-0 right-0 top-0 z-20 p-6"
      style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 20, padding: '1.5rem' }}
    >
      <div
        className="mx-auto flex max-w-7xl items-center justify-between"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: '80rem', margin: '0 auto' }}
      >
        <div className="flex items-center gap-2" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className="text-2xl font-bold text-white dark:text-slate-800">⎎</span>
          <span className={`text-xl font-bold text-white dark:text-slate-800 ${inter.className}`}>
            Taskboard
          </span>
        </div>
        <div className="flex items-center gap-3" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <ThemeToggle className="text-white dark:text-slate-800 ring-1 ring-white/30 dark:ring-slate-300/40" />
        </div>
      </div>
    </motion.nav>
  );
}

/** WebGL can be disabled (no GPU, blocked by policy, sandboxed browser). Probe before Three.js logs errors. */
function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

const STATIC_GLOW =
  'radial-gradient(ellipse at 50% 45%, rgba(129, 140, 248, 0.28), transparent 55%), radial-gradient(ellipse at 30% 70%, rgba(236, 72, 153, 0.16), transparent 50%), radial-gradient(ellipse at 72% 30%, rgba(34, 211, 238, 0.14), transparent 50%)';

// --- Three.js Canvas Component ---
function WovenCanvas() {
  const mountRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const showFallback = () => {
      mount.style.background = STATIC_GLOW;
    };
    if (!webglAvailable()) {
      showFallback();
      return;
    }
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      showFallback();
      return;
    }
    mount.style.background = '';

    const isDarkMode = resolvedTheme === 'dark';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.z = 5;

    renderer.setSize(window.innerWidth, window.innerHeight);
    // Cap pixel ratio at 1.5 — retina screens at 2x double GPU work for no visible gain
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    mount.appendChild(renderer.domElement);

    const mouse = new THREE.Vector2(0, 0);
    // THREE.Timer is the modern replacement for the deprecated THREE.Clock
    const timer = new THREE.Timer();

    // 8 000 particles: visually close to 50 000 but ~6× cheaper on the CPU.
    const PARTICLE_COUNT = 8_000;
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const originalPositions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const velocities = new Float32Array(PARTICLE_COUNT * 3);

    const geometry = new THREE.BufferGeometry();
    const torusKnot = new THREE.TorusKnotGeometry(1.5, 0.5, 200, 32);
    const sourcePositions = torusKnot.attributes.position;
    const srcLen = sourcePositions.count;

    const _color = new THREE.Color();
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const vi = i % srcLen;
      const x = sourcePositions.getX(vi);
      const y = sourcePositions.getY(vi);
      const z = sourcePositions.getZ(vi);
      const base = i * 3;
      positions[base] = x;
      positions[base + 1] = y;
      positions[base + 2] = z;
      originalPositions[base] = x;
      originalPositions[base + 1] = y;
      originalPositions[base + 2] = z;
      _color.setHSL(Math.random(), 0.8, isDarkMode ? 0.5 : 0.7);
      colors[base] = _color.r;
      colors[base + 1] = _color.g;
      colors[base + 2] = _color.b;
      // velocities initialised to 0 by Float32Array
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.025,
      vertexColors: true,
      blending: isDarkMode ? THREE.NormalBlending : THREE.AdditiveBlending,
      transparent: true,
      opacity: isDarkMode ? 1.0 : 0.8,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    const handleMouseMove = (event: MouseEvent) => {
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('mousemove', handleMouseMove);

    // Pre-allocate scalars to avoid per-loop GC pressure
    const MX = mouse.x * 3;
    const MY = mouse.y * 3;
    const INFLUENCE = 1.5;
    const REPEL = 0.01;
    const RETURN = 0.001;
    const DAMPING = 0.95;

    let rafId = 0;
    const animate = () => {
      timer.update();
      const elapsed = timer.getElapsed();

      const mx = mouse.x * 3;
      const my = mouse.y * 3;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const b = i * 3;
        const px = positions[b],     py = positions[b + 1], pz = positions[b + 2];
        const ox = originalPositions[b], oy = originalPositions[b + 1], oz = originalPositions[b + 2];
        let   vx = velocities[b],    vy = velocities[b + 1], vz = velocities[b + 2];

        // Mouse repulsion — inline distance + force, zero allocations
        const dx = px - mx, dy = py - my, dz = pz;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < INFLUENCE && dist > 0) {
          const force = (INFLUENCE - dist) * REPEL / dist;
          vx += dx * force;
          vy += dy * force;
          vz += dz * force;
        }

        // Spring return to original position
        vx += (ox - px) * RETURN;
        vy += (oy - py) * RETURN;
        vz += (oz - pz) * RETURN;

        // Damping
        vx *= DAMPING; vy *= DAMPING; vz *= DAMPING;

        positions[b]     = px + vx;
        positions[b + 1] = py + vy;
        positions[b + 2] = pz + vz;
        velocities[b]     = vx;
        velocities[b + 1] = vy;
        velocities[b + 2] = vz;
      }
      // Suppress unused-variable warnings
      void MX; void MY;

      geometry.attributes.position.needsUpdate = true;
      points.rotation.y = elapsed * 0.05;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      geometry.dispose();
      material.dispose();
      torusKnot.dispose();
      renderer.dispose();
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [resolvedTheme]);

  return <div ref={mountRef} style={{ position: 'absolute', inset: 0, zIndex: 0 }} />;
}
