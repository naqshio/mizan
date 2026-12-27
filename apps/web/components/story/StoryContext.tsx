"use client";

import { createContext, useContext } from "react";
import type { StoryMode } from "@/lib/story/capabilities";

/** "static" until the client has measured the device, so SSR output is always fully readable. */
export const StoryModeContext = createContext<StoryMode>("static");

export function useStoryMode(): StoryMode {
  return useContext(StoryModeContext);
}
