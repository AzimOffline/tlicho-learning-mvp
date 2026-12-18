import type { Config } from "tailwindcss";

import rootConfig from "../tailwind.config";

// The iOS/Android bundle shares the web app's design tokens; only the files
// Tailwind scans differ.
const config = {
  ...rootConfig,
  content: [
    "./app/**/*.{ts,tsx}",
    "../app/demo/**/*.{ts,tsx}",
    "../app/(main)/practice/trail-dash.tsx",
    "../app/about/**/*.{ts,tsx}",
    "../components/**/*.{ts,tsx}",
    "../lib/**/*.{ts,tsx}",
  ],
} satisfies Config;

export default config;
