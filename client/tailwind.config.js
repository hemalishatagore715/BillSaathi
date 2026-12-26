/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        navy: {
          950: '#09111E',
          900: '#0F172A',
          800: '#1E293B',
          700: '#334155',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -16px rgba(15, 23, 42, 0.10)',
        elevated: '0 4px 12px -2px rgba(15, 23, 42, 0.06), 0 18px 36px -18px rgba(15, 23, 42, 0.12)',
      },
    },
  },
  plugins: [],
};
