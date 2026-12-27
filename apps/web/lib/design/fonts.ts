import { Fraunces, Manrope, Noto_Naskh_Arabic, Noto_Nastaliq_Urdu } from "next/font/google";

// preload: false so text-only and low-bandwidth visitors never download font files they do not render.
/** Editorial serif for display text. */
export const serif = Fraunces({ subsets: ["latin"], variable: "--font-serif", display: "swap", preload: false });
/** Geometric sans for UI text. */
export const sans = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap", preload: false });
/** Arabic script faces, loaded only by RTL locales through CSS variables. */
export const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], variable: "--font-naskh", display: "swap", preload: false });
export const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], variable: "--font-nastaliq", display: "swap", preload: false });

export const fontVariables = [serif.variable, sans.variable, naskh.variable, nastaliq.variable].join(" ");
