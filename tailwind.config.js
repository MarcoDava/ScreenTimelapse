/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"Azeret Mono"', 'monospace'],
        sans: ['"Outfit"', 'sans-serif'],
      },
      colors: {
        surface: {
          DEFAULT: '#0A0A0C',
          1: '#111115',
          2: '#18181E',
          3: '#1F1F27',
        },
        border: '#2A2A35',
        'border-dim': '#1C1C24',
        rec: '#FF2D20',
        pause: '#F59E0B',
        success: '#22C55E',
        dim: '#52525E',
        muted: '#71717A',
        primary: '#F4F4F5',
      },
      keyframes: {
        pulse_rec: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideRight: {
          from: { maxWidth: '0', opacity: '0' },
          to: { maxWidth: '300px', opacity: '1' },
        },
      },
      animation: {
        rec: 'pulse_rec 1.4s ease-in-out infinite',
        fadeIn: 'fadeIn 0.2s ease-out',
        slideRight: 'slideRight 0.25s ease-out forwards',
      },
    },
  },
  plugins: [],
};
