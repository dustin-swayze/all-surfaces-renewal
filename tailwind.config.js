/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Brand palette: deep blue primary with a warm amber accent. The logo is
        // lime green and black; which way the brand goes is the owner's call
        // (see docs/redesign-build-2026-12.md).
        brand: {
          DEFAULT: '#1e3a5f',
          dark: '#152a47',
          light: '#2f5785',
        },
        accent: {
          DEFAULT: '#d97706',
          dark: '#b45309',
          light: '#f59e0b',
        },
      },
      fontFamily: {
        // System stacks only: no font host to add to the CSP, nothing to download.
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          'Arial',
          'sans-serif',
        ],
        serif: ['"Iowan Old Style"', '"Palatino Linotype"', 'Palatino', '"Book Antiqua"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
