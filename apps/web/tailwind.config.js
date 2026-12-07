
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "var(--brand-primary)",
          hover: "var(--brand-primary-hover)",
          light: "var(--brand-primary-light)",
          border: "var(--brand-primary-border)",
          navy: "var(--brand-navy)",
        },
        app: {
          background: "var(--app-background)",
          surface: "var(--surface)",
          border: "var(--border)",
        },
      },
    },
  },
  plugins: [],
};
