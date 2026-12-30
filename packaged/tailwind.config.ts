import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        body: ["Inter", "sans-serif"],
        headline: ["Space Grotesk", "sans-serif"],
      },
      colors: {
        ink: "#1c2744",
        primary: "#455CA1",
        accent: "#73BDF3",
        canvas: "#EBEDF9",
      },
    },
  },
  plugins: [],
} satisfies Config;
