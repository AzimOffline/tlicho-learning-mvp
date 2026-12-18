import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  prettier,
  {
    files: ["components/modals/*.tsx"],
    rules: {
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([
    "node_modules/**",
    ".next/**",
    ".open-next/**",
    ".wrangler/**",
    "out/**",
    "build/**",
    "android/**",
    "ios/App/App/public/**",
    "ios/App/build/**",
    "dist/**",
    "mobile/.next/**",
    "mobile/out/**",
    "mobile/public/**",
    "mobile/postcss.config.js",
    "next-env.d.ts",
  ]),
]);
