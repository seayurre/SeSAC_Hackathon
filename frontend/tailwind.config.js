/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Pretendard', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', 'sans-serif'],
      },
      colors: {
        primary: {
          50: '#f5f3ff',   // 매우 밝은 보라
          100: '#dfd6fc',  // 밝은 보라 (#dfd6fc)
          200: '#c4b5fd',  // 조금 더 진한 밝은 보라
          300: '#ac94fc',  // 중간 밝은 보라 (#ac94fc)
          400: '#9378fc',  // 중간 보라 (#9378fc)
          500: '#542cfc',  // 메인 보라 (#542cfc)
          600: '#4c26e0',  // 조금 더 진한 보라
          700: '#3d1fb8',  // 진한 보라
          800: '#2a1580',  // 매우 진한 보라
          900: '#1a0d4d',  // 거의 검은 보라
        },
      }
    },
  },
  plugins: [],
}

