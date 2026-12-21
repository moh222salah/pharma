import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0d1b1e",
        teal: {
          50: "#eefbf6", 100: "#d5f5e8", 200: "#aeead5", 300: "#78d8bc",
          400: "#41bf9d", 500: "#1fa382", 600: "#128268", 700: "#0f6855",
          800: "#105345", 900: "#0f4439",
        },
        sand: "#f6f5f1",
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "Segoe UI", "Noto Sans Arabic", "Tahoma", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(13,27,30,.06), 0 8px 24px -12px rgba(13,27,30,.18)",
      },
    },
  },
  plugins: [],
};
export default config;
