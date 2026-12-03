/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        munshi: {
          sidebar: '#0b3d29',
          sidebarActive: '#125137',
          sidebarHover: '#0f4831',
          primary: '#145c3a',
          primaryHover: '#0f482d',
          accent: '#1e7b4e',
          softGreen: '#eef6f0',
          lightGreen: '#e3f2e7',
          cardBorder: '#e2ede5',
          textDark: '#0e2b1f',
          textMuted: '#587365',
          canvas: '#f8faf8',
          cardBg: '#ffffff',
          alertBg: '#fff2f2',
          alertBorder: '#ffdede',
          alertText: '#d93838'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        urdu: ['"Noto Nastaliq Urdu"', '"Noto Sans Arabic"', 'Tahoma', 'Arial', 'sans-serif']
      }
    },
  },
  plugins: [],
}