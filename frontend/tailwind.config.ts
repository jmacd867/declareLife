import type { Config } from "tailwindcss";

// All colors reference CSS variables defined in globals.css.
// Toggling the `.dark` class on <html> switches the entire palette automatically.
// Colors that need opacity modifier support (e.g. border-outline-variant/15) use
// the RGB triplet format with <alpha-value> interpolation.

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Surface hierarchy
        "background": "var(--background)",
        "surface": "var(--surface)",
        "surface-bright": "var(--surface-bright)",
        "surface-dim": "var(--surface-dim)",
        "surface-container-lowest": "var(--surface-container-lowest)",
        "surface-container-low": "var(--surface-container-low)",
        "surface-container": "var(--surface-container)",
        "surface-container-high": "var(--surface-container-high)",
        "surface-container-highest": "var(--surface-container-highest)",
        // Text
        "on-surface": "rgb(var(--on-surface-rgb) / <alpha-value>)",
        "on-surface-variant": "var(--on-surface-variant)",
        "on-background": "var(--on-background)",
        // Borders
        "outline": "var(--outline)",
        "outline-variant": "rgb(var(--outline-variant-rgb) / <alpha-value>)",
        // Primary
        "primary": "rgb(var(--primary-rgb) / <alpha-value>)",
        "primary-container": "var(--primary-container)",
        "primary-fixed": "var(--primary-fixed)",
        "primary-fixed-dim": "var(--primary-fixed-dim)",
        "on-primary": "var(--on-primary)",
        "on-primary-container": "var(--on-primary-container)",
        "on-primary-fixed": "var(--on-primary-fixed)",
        "on-primary-fixed-variant": "var(--on-primary-fixed-variant)",
        "inverse-primary": "var(--inverse-primary)",
        // Secondary
        "secondary": "var(--secondary)",
        "secondary-container": "var(--secondary-container)",
        "secondary-fixed": "var(--secondary-fixed)",
        "secondary-fixed-dim": "var(--secondary-fixed-dim)",
        "on-secondary": "var(--on-secondary)",
        "on-secondary-container": "var(--on-secondary-container)",
        "on-secondary-fixed": "var(--on-secondary-fixed)",
        "on-secondary-fixed-variant": "var(--on-secondary-fixed-variant)",
        // Tertiary
        "tertiary": "var(--tertiary)",
        "tertiary-fixed": "var(--tertiary-fixed)",
        "on-tertiary-fixed": "var(--on-tertiary-fixed)",
        "on-tertiary-fixed-variant": "var(--on-tertiary-fixed-variant)",
        // Error
        "error": "var(--error)",
        "error-container": "var(--error-container)",
        "on-error": "var(--on-error)",
        "on-error-container": "var(--on-error-container)",
        // Misc
        "inverse-surface": "var(--inverse-surface)",
        "inverse-on-surface": "var(--inverse-on-surface)",
        "surface-tint": "var(--surface-tint)",
        "surface-variant": "var(--surface-variant)",
        // Semantic status colors
        "status-healthy": "var(--status-healthy)",
        "status-healthy-bg": "var(--status-healthy-bg)",
        "status-healthy-border": "var(--status-healthy-border)",
        "status-healthy-text": "var(--status-healthy-text)",
        "status-warning": "var(--status-warning)",
        "status-warning-bg": "var(--status-warning-bg)",
        "status-warning-border": "var(--status-warning-border)",
        "status-warning-text": "var(--status-warning-text)",
        "status-violation": "var(--status-violation)",
        "status-violation-bg": "var(--status-violation-bg)",
        "status-violation-border": "var(--status-violation-border)",
        "status-violation-text": "var(--status-violation-text)",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
      borderRadius: {
        sm: "0.25rem",
        DEFAULT: "0.375rem",
        md: "0.5rem",
        lg: "0.75rem",
        xl: "1rem",
        "2xl": "1.25rem",
        "3xl": "1.5rem",
        full: "9999px",
      },
      boxShadow: {
        ambient: "0 20px 50px rgba(21, 28, 39, 0.05)",
        "ambient-sm": "0 4px 20px rgba(21, 28, 39, 0.04)",
        "primary-glow": "0 8px 24px rgba(0, 88, 190, 0.2)",
      },
      animation: {
        "fade-in": "fadeIn 0.3s ease-in-out",
        "slide-up": "slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { transform: "translateY(12px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
