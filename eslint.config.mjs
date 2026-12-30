import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  { ignores: ["jarvis/**", ".next/**", "src/db/generated/**", "public/**", "next-env.d.ts", "playwright-report/**", "test-results/**"] },
  ...next,
  ...typescript,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      eqeqeq: ["error", "always", { null: "ignore" }],
    },
  },
  {
    // Three.js objects are mutable by design: the renderer updates materials, cameras and matrices in place, inside effects
    // and frame callbacks, precisely to avoid React renders. The rule cannot tell those from React values.
    files: ["src/features/scene/render/**", "src/features/editor/scene-tools.tsx"],
    rules: { "react-hooks/immutability": "off" },
  },
];

export default config;
