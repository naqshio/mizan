/**
 * MIZAN brand tokens. Every text/background pairing used in the UI must be listed in
 * `textPairings` (normal text, >= 4.5:1) or `largeTextPairings` (>= 24px or 18.66px bold, >= 3:1).
 * `contrast.test.ts` enforces both lists.
 */
export const colors = {
  obsidian: "#0B1010",
  ink: "#141B1B",
  line: "#24302F",
  gold: "#D6B46E",
  emerald: "#075C49",
  jade: "#3CC79A",
  crimson: "#F06A6A",
  ivory: "#F3EEE2",
  mist: "#A3ADA8",
} as const;

export type ColorToken = keyof typeof colors;

export type Pairing = [foreground: ColorToken, background: ColorToken];

export const textPairings: readonly Pairing[] = [
  ["ivory", "obsidian"],
  ["mist", "obsidian"],
  ["gold", "obsidian"],
  ["jade", "obsidian"],
  ["crimson", "obsidian"],
  ["ivory", "ink"],
  ["mist", "ink"],
  ["gold", "ink"],
  ["jade", "ink"],
  ["crimson", "ink"],
  ["ivory", "emerald"],
  ["obsidian", "gold"],
];

export const largeTextPairings: readonly Pairing[] = [["gold", "emerald"]];

/** Non-text UI components (borders, focus rings, chart marks) need >= 3:1 (WCAG 1.4.11). */
export const nonTextPairings: readonly Pairing[] = [
  ["gold", "obsidian"],
  ["jade", "obsidian"],
  ["crimson", "obsidian"],
  ["gold", "ink"],
];
