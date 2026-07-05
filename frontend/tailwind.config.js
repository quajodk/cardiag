/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: '#0F1115',
          raised: '#181B22',
          elevated: '#1E2230',
          overlay: '#252A3A',
        },
        accent: {
          DEFAULT: '#3B82F6',
          hover: '#2563EB',
        },
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
        muted: '#6B7280',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}
