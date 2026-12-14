/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Noto Sans Arabic', 'Helvetica Neue', 'Arial', 'sans-serif'] },
      colors: {
        brand: { 50: '#f1f5fd', 100: '#e1e9fa', 200: '#c4d3f4', 400: '#8aa6e6', 500: '#6f8fdc', 600: '#5a79c8', 700: '#455fa8', 800: '#364a85' },
        coral: { 100: '#ffe1e3', 400: '#fb8c95', 500: '#f4727d', 600: '#e55562' },
        ink: { 900: '#0b1220', 800: '#111a2e', 700: '#1a2540' },
      },
      boxShadow: {
        card: '0 4px 24px -8px rgba(70,80,140,.18), inset 0 1px 0 rgba(255,255,255,.8)',
        glass: '0 24px 60px -20px rgba(90,70,140,.35)',
        pop: '0 12px 32px -8px rgba(16,24,40,.25), 0 4px 8px -4px rgba(16,24,40,.1)',
      },
      keyframes: {
        'slide-up': { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } },
        pop: { from: { opacity: 0, transform: 'scale(.96)' }, to: { opacity: 1, transform: 'none' } },
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
      },
      animation: { 'slide-up': 'slide-up .2s ease-out', pop: 'pop .15s ease-out', fade: 'fade .15s ease-out' },
    },
  },
  plugins: [],
};
