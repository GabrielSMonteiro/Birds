/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Paleta Papelaria Artesanal em Aquarela (dinâmica por tema Azul Céu / Rosa Chá)
        paper:   'var(--theme-bg)',
        surface: '#FFFDF9',
        sand:    'var(--theme-soft)',
        sepia:   '#5A4A42',
        ink: {
          DEFAULT: '#3A2F2A',
          muted:   '#786860',
        },
        flow: {
          green:        '#2E8B57',
          'green-soft': '#DCF2E4',
        },
        rebel: {
          coral:        '#E05A47',
          'coral-soft': '#FCE2DE',
        },
        nest: '#EAB308',
        sky:  '#4A8FE7',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'sans-serif'],
        sans:    ['"Plus Jakarta Sans"', 'sans-serif'],
        hand:    ['"Patrick Hand"', 'cursive'],
      },
      boxShadow: {
        // Sombras suaves no tom do tema pastel (substituem o preto chapado)
        'hard-xs':    '0 2px 0 var(--theme-shadow)',
        'hard':       '0 4px 0 var(--theme-shadow), 0 6px 14px -6px rgba(90, 74, 66, 0.14)',
        'hard-lg':    '0 6px 0 var(--theme-shadow), 0 12px 24px -10px rgba(90, 74, 66, 0.16)',
        'hard-xl':    '0 8px 0 var(--theme-shadow), 0 16px 30px -12px rgba(90, 74, 66, 0.18)',
        'hard-press': '0 1px 0 var(--theme-shadow)',
      },
      borderRadius: {
        'card': '1.25rem',
        'btn':  '0.875rem',
      },
      keyframes: {
        'stamp': {
          '0%':   { transform: 'scale(1.6) rotate(-8deg)', opacity: '0' },
          '60%':  { transform: 'scale(0.9) rotate(2deg)',  opacity: '1' },
          '100%': { transform: 'scale(1) rotate(0deg)',    opacity: '1' },
        },
        'shake': {
          '0%, 100%': { transform: 'translateX(0)' },
          '15%': { transform: 'translateX(-6px)' },
          '30%': { transform: 'translateX(6px)' },
          '45%': { transform: 'translateX(-4px)' },
          '60%': { transform: 'translateX(4px)' },
          '75%': { transform: 'translateX(-2px)' },
          '90%': { transform: 'translateX(2px)' },
        },
        'feather-fall': {
          '0%':   { opacity: '1', transform: 'translateY(0) rotate(0deg)' },
          '100%': { opacity: '0', transform: 'translateY(40px) rotate(45deg)' },
        },
        'wing-flap': {
          '0%, 100%': { transform: 'scaleY(1)' },
          '50%':      { transform: 'scaleY(-0.4)' },
        },
        'nest-bounce': {
          '0%, 100%': { transform: 'scale(1)' },
          '40%':      { transform: 'scale(1.08)' },
          '70%':      { transform: 'scale(0.96)' },
        },
        'score-pop': {
          '0%':   { transform: 'scale(0) translateY(-8px)', opacity: '0' },
          '60%':  { transform: 'scale(1.3) translateY(-16px)', opacity: '1' },
          '100%': { transform: 'scale(1) translateY(-24px)',   opacity: '0' },
        },
      },
      animation: {
        'stamp':       'stamp 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
        'shake':       'shake 0.4s ease-in-out',
        'feather':     'feather-fall 0.6s ease-in forwards',
        'wing':        'wing-flap 0.14s ease-in-out infinite',
        'nest-bounce': 'nest-bounce 0.5s ease-in-out',
        'score-pop':   'score-pop 0.8s ease-out forwards',
      },
    },
  },
  plugins: [],
}
