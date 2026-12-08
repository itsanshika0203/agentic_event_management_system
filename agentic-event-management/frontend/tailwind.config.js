/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        ink: '#0B1F44',
        brand: {
          50: '#EFF5FF', 100: '#DBE8FE', 200: '#BFD5FD', 300: '#93B8FB', 400: '#6094F7',
          500: '#3B73F0', 600: '#2457DC', 700: '#1D45B8', 800: '#1B3B93', 900: '#16306F',
        },
      },
      boxShadow: { card: '0 1px 2px rgba(16,42,94,.05), 0 4px 16px -6px rgba(16,42,94,.10)' },
    },
  },
  plugins: [],
}
