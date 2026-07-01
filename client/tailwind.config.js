/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F6F3EC',
        ink: '#1B1A17',
        inkmuted: '#5B574C',
        rule: '#DEDACB',
        signal: '#D6451E',
        moss: '#2F5D4A',
        line: '#C9C4AE',
        bubble: '#FFFFFF',
        bubbleSelf: '#1B1A17',
      },
      fontFamily: {
        display: ['Georgia', '"Iowan Old Style"', '"Palatino Linotype"', 'Palatino', 'serif'],
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"SF Mono"', '"IBM Plex Mono"', '"Cascadia Code"', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 0 rgba(27,26,23,0.06)',
        bubble: '0 1px 2px rgba(27,26,23,0.08)',
      },
      keyframes: {
        pulse_dot: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
        slide_in: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        pulse_dot: 'pulse_dot 1.8s ease-in-out infinite',
        slide_in: 'slide_in 0.18s ease-out',
      },
    },
  },
  plugins: [],
}
