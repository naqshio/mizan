/**
 * Mutable story state shared with the 3D layer. Read inside requestAnimationFrame/useFrame
 * so scroll updates never trigger React re-renders (60 fps budget).
 */
export const storyState = {
  /** Index of the scene currently in view (0-5). */
  active: 0,
  /** 0..1 progress through the active scene. */
  progress: 0,
};

export const SCENE_IDS = ["forward", "echo", "missing-line", "human-cost", "evidence", "your-turn"] as const;
export type SceneId = (typeof SCENE_IDS)[number];
