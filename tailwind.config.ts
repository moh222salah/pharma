import type { Config } from "tailwindcss";

/**
 * Every colour is a token, so light and dark are one switch and a status colour
 * (offline, near expiry, danger, success) means the same thing everywhere.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        "surface-2": "rgb(var(--surface-2) / <alpha-value>)",
        border: "rgb(var(--border) / <alpha-value>)",
        line: "rgb(var(--border) / var(--border-alpha))",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        accent: {
          DEFAULT: "rgb(var(--accent) / <alpha-value>)",
          hover: "rgb(var(--accent-hover) / <alpha-value>)",
          soft: "rgb(var(--accent-soft) / <alpha-value>)",
          ink: "rgb(var(--accent-ink) / <alpha-value>)",
        },
        success: "rgb(var(--success) / <alpha-value>)",
        warn: "rgb(var(--warn) / <alpha-value>)",
        danger: "rgb(var(--danger) / <alpha-value>)",
        offline: "rgb(var(--offline) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-latin)", "var(--font-arabic)", "system-ui", "Tahoma", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: { xl: "0.875rem", "2xl": "1.125rem", "3xl": "1.5rem" },
      boxShadow: {
        card: "0 1px 2px rgb(var(--shadow) / .05), 0 10px 30px -18px rgb(var(--shadow) / .35)",
        pop: "0 24px 60px -24px rgb(var(--shadow) / .45), 0 2px 6px rgb(var(--shadow) / .08)",
      },
      transitionTimingFunction: { out: "cubic-bezier(.22,.61,.36,1)" },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "pop-in": { from: { opacity: "0", transform: "scale(.97)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "0%": { opacity: ".45" }, "50%": { opacity: ".9" }, "100%": { opacity: ".45" } },
        "slide-in": { from: { transform: "translateX(var(--slide-from, 12px))", opacity: "0" }, to: { transform: "none", opacity: "1" } },
      },
      animation: {
        "fade-up": "fade-up .24s cubic-bezier(.22,.61,.36,1) both",
        "pop-in": "pop-in .18s cubic-bezier(.22,.61,.36,1) both",
        shimmer: "shimmer 1.4s ease-in-out infinite",
        "slide-in": "slide-in .22s cubic-bezier(.22,.61,.36,1) both",
      },
    },
  },
  plugins: [],
};
export default config;
