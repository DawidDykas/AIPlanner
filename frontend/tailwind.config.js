/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Ink & Violet: plum canvas, violet signal, paper text.
        ink: {
          950: "#0E0A14",
          900: "#14101C",
          850: "#191322",
          800: "#1F1829",
          700: "#2A2136",
          600: "#3A2F4A",
        },
        violet: {
          300: "#C9B8FF",
          400: "#A98BFF",
          500: "#7A5AF8",
          600: "#6A4AE8",
          700: "#5636C9",
          800: "#3B2A63",
          900: "#2A1D4A",
        },
        // Keep the existing `primary-*` utilities, now violet.
        primary: {
          50: "#F3EEFF",
          100: "#E6DDFF",
          200: "#CDBAFF",
          300: "#C9B8FF",
          400: "#A98BFF",
          500: "#7A5AF8",
          600: "#6A4AE8",
          700: "#5636C9",
          800: "#3B2A63",
          900: "#2A1D4A",
          950: "#1A1230",
        },
        acid: "#D8F26B",
        amber: "#E9B872",
        coral: "#F08A8A",
        paper: "#F4EFFA",
        muted: "#B4A8C4",
        faint: "#7E718F",
        line: "#2E2540",
      },
      fontFamily: {
        display: [
          '"Space Grotesk Variable"',
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      animation: {
        "check-bounce": "check-bounce 0.22s ease-out",
        "fade-in": "fade-in 0.18s ease-out",
        "slide-in": "slide-in 0.18s ease-out",
        "pulse-ring": "pulse-ring 1.5s ease-out infinite",
      },
      keyframes: {
        "check-bounce": {
          "0%": { transform: "scale(0.92)", opacity: "0.4" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "slide-in": {
          "0%": { opacity: "0", transform: "translateX(-6px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(0.95)", opacity: "0.7" },
          "50%": { transform: "scale(1)", opacity: "1" },
          "100%": { transform: "scale(0.95)", opacity: "0.7" },
        },
      },
    },
  },
  plugins: [],
};
