import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        studio: {
          canvas: "#0A0A0A",
          panel: "#111111",
          card: "#181818",
          hover: "#1C1C1C",
          border: "#262626",
          text: "#F5F5F5",
          secondary: "#A1A1AA",
          muted: "#71717A",
          accent: "#2563EB",
          accentHover: "#1D4ED8",
          keep: "#16A34A",
          warn: "#D97706",
          cut: "#DC2626",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
