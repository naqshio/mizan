"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { SCENE_IDS, storyState } from "@/lib/story/state";
import { useStoryMode } from "./StoryContext";

interface SceneFrameProps {
  index: number;
  number: string;
  title: string;
  kicker: string;
  children: ReactNode;
  /** Visual element shown beside the narration (DOM, not canvas, so it is always accessible). */
  aside?: ReactNode;
}

/**
 * One story scene. In motion modes the content is sticky and fades/slides with scroll progress
 * (transform + opacity only). In static mode it renders as a normal, fully readable section.
 */
export function SceneFrame({ index, number, title, kicker, children, aside }: SceneFrameProps) {
  const mode = useStoryMode();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const opacity = useTransform(scrollYProgress, [0.1, 0.3, 0.7, 0.9], [0, 1, 1, 0]);
  const y = useTransform(scrollYProgress, [0.1, 0.3, 0.7, 0.9], [48, 0, 0, -48]);
  const headingId = `scene-${SCENE_IDS[index] ?? index}-title`;

  useEffect(() => {
    if (mode === "static") return;
    return scrollYProgress.on("change", (v) => {
      if (v > 0.2 && v < 0.8) {
        storyState.active = index;
        storyState.progress = (v - 0.2) / 0.6;
      }
    });
  }, [mode, scrollYProgress, index]);

  const content = (
    <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 md:grid-cols-2">
      <div className="flex flex-col gap-5">
        <p className="font-sans text-sm uppercase tracking-[0.3em] text-gold">
          <span aria-hidden="true">{number}</span>
          <span className="sr-only">Scene {Number(number)}:</span> {kicker}
        </p>
        <h2 id={headingId} className="font-serif text-4xl leading-tight text-ivory md:text-6xl">
          {title}
        </h2>
        <div className="flex max-w-prose flex-col gap-4 text-lg leading-relaxed text-mist">{children}</div>
      </div>
      {aside ? <div className="w-full">{aside}</div> : null}
    </div>
  );

  if (mode === "static") {
    return (
      <section ref={ref} aria-labelledby={headingId} className="border-b border-line/50 py-20">
        {content}
      </section>
    );
  }

  return (
    <section ref={ref} aria-labelledby={headingId} className="relative min-h-[160vh]">
      <div className="sticky top-0 flex min-h-screen items-center">
        <motion.div style={{ opacity, y }} className="w-full will-change-transform">
          {content}
        </motion.div>
      </div>
    </section>
  );
}
