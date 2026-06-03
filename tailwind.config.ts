import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}", "./frontend/src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#101113",
          900: "#17191d",
          800: "#20242a",
          700: "#2e343d",
        },
        paper: {
          50: "#fbfaf7",
          100: "#f2efe8",
          200: "#dfdacd",
        },
        moss: {
          400: "#7aae70",
          500: "#5d9659",
          700: "#376236",
        },
        ember: {
          400: "#db7b52",
          500: "#c9603c",
        },
        skyline: {
          400: "#6296bd",
          500: "#477da5",
        },
      },
      boxShadow: {
        soft: "0 16px 40px rgb(15 23 42 / 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
