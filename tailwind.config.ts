import type { Config } from "tailwindcss";
import tailwindAnimate from "tailwindcss-animate";

const config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"Inter"',
          "system-ui",
          '"Segoe UI"',
          '"Noto Sans"',
          '"Arial Unicode MS"',
          "sans-serif",
        ],
        display: [
          "ui-rounded",
          '"SF Pro Rounded"',
          "-apple-system",
          "BlinkMacSystemFont",
          "system-ui",
          '"Segoe UI"',
          '"Noto Sans"',
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgb(15 40 70 / 0.04), 0 8px 24px -12px rgb(15 40 70 / 0.14)",
        lift: "0 2px 4px rgb(15 40 70 / 0.05), 0 18px 40px -18px rgb(15 40 70 / 0.28)",
        glow: "0 18px 50px -20px rgb(14 116 144 / 0.65)",
        "inner-top": "inset 0 1px 0 rgb(255 255 255 / 0.65)",
      },
      colors: {
        ink: {
          DEFAULT: "#0b2540",
          soft: "#33506d",
          muted: "#6b829a",
        },
        aurora: {
          sky: "#38bdf8",
          teal: "#14b8a6",
          green: "#34d399",
          violet: "#8b5cf6",
          night: "#062a4d",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "aurora-drift": {
          "0%": { transform: "translate3d(0,0,0) scale(1)" },
          "50%": { transform: "translate3d(-6%,4%,0) scale(1.08)" },
          "100%": { transform: "translate3d(5%,-3%,0) scale(1.02)" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "aurora-drift": "aurora-drift 18s ease-in-out infinite alternate",
        "fade-up": "fade-up 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both",
      },
    },
  },
  plugins: [tailwindAnimate],
} satisfies Config;

export default config;
