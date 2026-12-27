import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const serverOnlyModules = ["@/lib/supabase/admin", "@/lib/env.server", "@/lib/ai/*"];

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "lib/extension/bundle.generated.ts", "scripts/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
    },
  },
  {
    // Client components must never import server-only modules (service role keys, AI keys).
    files: ["components/**/*.tsx", "app/**/*.client.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: serverOnlyModules, message: "Server-only module. Do not import from client code." }] },
      ],
    },
  },
];

export default config;
