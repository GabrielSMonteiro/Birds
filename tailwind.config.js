/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // --- DESIGN TOKENS DO DESIGN.md ---
        paper:   '#FAF5E9',  // fundo principal da mesa
        surface: '#FFFDF8',  // cartas, lousinhas, cards
        sand:    '#EFE6D0',  // fundos secundários, slots vazios
        ink: {
          DEFAULT: '#262322', // texto, contornos, sombras duras
          muted:   '#635C56', // subtítulos e placeholders
        },
        flow: {
          green:      '#2E8B57',
          'green-soft': '#DCF2E4',
        },
        rebel: {
          coral:      '#E05A47',
          'coral-soft': '#FCE2DE',
        },
        nest:  '#EAB308',  // ninho central, botão primário, ocre
        sky:   '#4A8FE7',  // acentos de categoria e seleção ativa
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'sans-serif'],
        sans:    ['"Plus Jakarta Sans"', 'sans-serif'],
        hand:    ['"Patrick Hand"', 'cursive'],
      },
      boxShadow: {
        // Sombras duras táteis — sem blur
        'hard-xs': '0 2px 0 #262322',
        'hard':    '0 4px 0 #262322',
        'hard-lg': '0 6px 0 #262322',
        'hard-xl': '0 8px 0 #262322',
        // Estado de clique pressionado
        'hard-press': '0 1px 0 #262322',
      },
      borderRadius: {
        'card': '1rem',       // 16px — cartas e modais
        'btn':  '0.75rem',    // 12px — botões e badges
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
