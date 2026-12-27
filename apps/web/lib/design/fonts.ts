import { Fraunces, Manrope, Noto_Naskh_Arabic, Noto_Nastaliq_Urdu } from "next/font/google";

/** Editorial serif for display text. */
export const serif = Fraunces({ subsets: ["latin"], variable: "--font-serif", display: "swap" });
/** Geometric sans for UI text. */
export const sans = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
/** Arabic script faces, loaded only by RTL locales through CSS variables. */
export const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], variable: "--font-naskh", display: "swap" });
export const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], variable: "--font-nastaliq", display: "swap" });

export const fontVariables = [serif.variable, sans.variable, naskh.variable, nastaliq.variable].join(" ");
