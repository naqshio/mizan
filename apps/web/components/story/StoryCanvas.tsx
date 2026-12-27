"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BufferGeometry, Points } from "three";
import { colors } from "@/lib/design/tokens";
import { FORMATIONS } from "@/lib/story/formations";
import { SCENE_IDS, storyState } from "@/lib/story/state";

/**
 * Draw-call budget: 1 (a single THREE.Points). Positions morph on the CPU between precomputed
 * formations; with <= 1,400 points this stays well inside a 16 ms frame on mid-range phones.
 */
function Particles({ count }: { count: number }) {
  const formations = useMemo(() => SCENE_IDS.map((id) => FORMATIONS[id](count)), [count]);
  const current = useMemo(() => new Float32Array(formations[0] ?? new Float32Array(count * 3)), [formations, count]);
  const pointsRef = useRef<Points>(null);
  const geometryRef = useRef<BufferGeometry>(null);

  useFrame((state, delta) => {
    const target = formations[storyState.active] ?? formations[0];
    const geometry = geometryRef.current;
    if (!target || !geometry) return;
    const ease = 1 - Math.pow(0.04, Math.min(delta, 0.05)); // frame-rate independent easing
    for (let i = 0; i < current.length; i += 1) current[i] = (current[i] ?? 0) + ((target[i] ?? 0) - (current[i] ?? 0)) * ease;
    const attribute = geometry.getAttribute("position");
    attribute.needsUpdate = true;
    if (pointsRef.current) {
      pointsRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.15) * 0.12;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry ref={geometryRef}>
        <bufferAttribute attach="attributes-position" args={[current, 3]} />
      </bufferGeometry>
      <pointsMaterial color={colors.gold} size={0.035} sizeAttenuation transparent opacity={0.55} depthWrite={false} />
    </points>
  );
}

export default function StoryCanvas() {
  const count = typeof window !== "undefined" && window.innerWidth < 768 ? 600 : 1400;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  // Stop rendering when Act I is off screen or the tab is hidden (battery and frame budget).
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting) && !document.hidden));
    observer.observe(el);
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    // Sticky inside the story container: the layer spans Act I only and never covers the workspace.
    <div ref={wrapperRef} aria-hidden="true" className="pointer-events-none sticky top-0 z-0 -mb-[100vh] h-screen w-full">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0, 6], fov: 50 }}
        gl={{ antialias: false, alpha: true, powerPreference: "low-power" }}
        frameloop={visible ? "always" : "never"}
      >
        <Particles count={count} />
      </Canvas>
    </div>
  );
}
