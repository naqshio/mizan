"use client";

import { useEffect, useState, type ReactNode } from "react";
import { chooseStoryMode, readDeviceSignals, type StoryMode } from "@/lib/story/capabilities";
import { StoryModeContext } from "./StoryContext";

/**
 * Act I container. Server-rendered as the static story (readable without JS), then upgraded on the
 * client to scroll motion and, on capable devices, the lazy 3D layer.
 */
export function StoryStage({ children, canvas }: { children: ReactNode; canvas?: (mode: StoryMode) => ReactNode }) {
  const [mode, setMode] = useState<StoryMode>("static");

  useEffect(() => {
    const update = () => setMode(chooseStoryMode(readDeviceSignals()));
    update();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <StoryModeContext.Provider value={mode}>
      <div className="relative" data-story-mode={mode}>
        {canvas ? canvas(mode) : null}
        <div className="relative z-10">{children}</div>
      </div>
    </StoryModeContext.Provider>
  );
}
