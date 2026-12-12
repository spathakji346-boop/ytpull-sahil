/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          dark: '#7f1d29',
          main: '#ff3d57',
          light: '#ff7a8c',
          mist: '#ffb3bd',
          glow: '#ffd6dc',
        },
        accent: {
          dark: '#7a4a00',
          main: '#ffb020',
          light: '#ffd76e',
          foil: '#ffe9b8',
        },
        surface: {
          deep: '#08080b',
          dark: '#101016',
          main: '#15151d',
          light: '#22222c',
        },
        text: {
          dark: '#7d7d8e',
          main: '#b9b9c6',
          light: '#e8e8ee',
          white: '#f7f7f9',
        },
        mist: {
          blue: '#4fd1c5',
          purple: '#a78bfa',
          rose: '#ff7a8c',
        },
      },
      fontFamily: {
        title: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        body: ['"Manrope"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      animation: {
        'float': 'float 7s ease-in-out infinite',
        'glow-pulse': 'glow-pulse 3.4s ease-in-out infinite',
        'shimmer': 'shimmer 2.6s linear infinite',
        'fade-up': 'fade-up 0.7s ease-out forwards',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-14px)' },
        },
        'glow-pulse': {
          '0%, 100%': { opacity: '0.35' },
          '50%': { opacity: '0.9' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}
