import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#070b18",
          900: "#0b1124",
          850: "#0f1630",
          800: "#141d3b",
          700: "#1e2a52",
          600: "#2b3a6b",
        },
        lav: { 200: "#ddd6fe", 300: "#c4b5fd", 400: "#a78bfa" },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
