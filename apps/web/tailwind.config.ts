import type { Config } from "tailwindcss";
import { colors } from "./lib/design/tokens";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ...colors },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        naskh: ["var(--font-naskh)", "serif"],
        nastaliq: ["var(--font-nastaliq)", "serif"],
      },
      transitionTimingFunction: { mizan: "cubic-bezier(0.22, 1, 0.36, 1)" },
    },
  },
  plugins: [],
};

export default config;
