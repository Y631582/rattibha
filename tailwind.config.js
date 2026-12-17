/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Segoe UI', 'Tahoma', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#ECF7F3', 100: '#D3EEE4', 200: '#A5DCC9', 300: '#71C4AB',
          400: '#41A88C', 500: '#1F8A6E', 600: '#137058', 700: '#0F5A49',
          800: '#0E473B', 900: '#0C3A31',
        },
        brass: {
          50: '#FBF5E9', 100: '#F6E9C9', 200: '#EED49B', 300: '#E2BC6A',
          400: '#D5A646', 500: '#C08F2F', 600: '#9E7425', 700: '#7C5A20',
          800: '#5C431C', 900: '#423017',
        },
        sand: { 50: '#FBF9F5', 100: '#F5F1E9', 200: '#EBE4D7', 300: '#DCD2BF', 400: '#C4B69C' },
        ink: {
          50: '#F4F6F9', 100: '#E7EBF0', 200: '#C3CBD5', 300: '#8A97A6',
          400: '#5B6A7C', 500: '#3A4757', 600: '#26313F', 700: '#1A222D',
          800: '#121821', 900: '#0B0F14',
        },
      },
      borderRadius: { xl2: '1.25rem' },
      boxShadow: {
        card: '0 1px 2px rgba(11,15,20,0.04), 0 8px 24px -12px rgba(11,15,20,0.18)',
        lift: '0 2px 6px rgba(11,15,20,0.06), 0 18px 40px -18px rgba(11,15,20,0.28)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { 'fade-up': 'fade-up .35s ease-out both' },
    },
  },
  plugins: [],
}
