import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#00264D",
          75: "#405E7A",
        },
        stone: {
          100: "#F3F1ED",
          200: "#E9E7E2",
        },
        "flock-purple": "#78468C",
        "flock-lilac": "#DED6F2",
        sunflower: {
          DEFAULT: "#FFC533",
          edge: "#A87700",
        },
      },
      fontFamily: {
        heading: ["Poppins", "system-ui", "sans-serif"],
        body: ["Inter", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SF Mono", "JetBrains Mono", "Menlo", "monospace"],
      },
      borderRadius: {
        xl: "12px",
        "2xl": "16px",
        "3xl": "22px",
      },
    },
  },
  plugins: [],
};

export default config;
