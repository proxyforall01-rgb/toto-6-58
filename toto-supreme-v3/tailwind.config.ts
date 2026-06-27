import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#050818",
          900: "#080d2a",
          800: "#0d1540",
          700: "#152060",
        },
        indigo: {
          400: "#818cf8",
          500: "#6366f1",
          600: "#4f46e5",
        },
        hot:  "#f43f5e",
        warm: "#fb923c",
        cold: "#38bdf8",
        gold: "#fbbf24",
      },
      fontFamily: {
        mono: ["'DM Mono'", "monospace"],
        sans: ["'Inter'", "sans-serif"],
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4,0,0.6,1) infinite",
        "glow": "glow 2s ease-in-out infinite alternate",
      },
      keyframes: {
        glow: {
          from: { boxShadow: "0 0 5px #6366f140" },
          to:   { boxShadow: "0 0 20px #6366f180, 0 0 40px #6366f130" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
