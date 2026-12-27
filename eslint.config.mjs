import js from "@eslint/js";
import tseslint from "typescript-eslint";

// Root config used by packages/shared, workers/scanner and extension.
// apps/web has its own config that adds the Next.js rules.
export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "apps/web/**", "**/*.config.*"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
    },
  },
);
