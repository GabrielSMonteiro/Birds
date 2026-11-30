/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: '#FAF5E9',
          card: '#FFFDF8',
          muted: '#F0EAD6',
        },
        ink: {
          DEFAULT: '#262322',
          light: '#5A5450',
          faint: '#8E8580',
        },
        flock: {
          green: '#2E8B57', // Seguiu o Bando (Folha / Sálvia)
          coral: '#E05A47', // Pássaro Rebelde / Penalidade (Terracota)
          ochre: '#EAB308', // Ninho Central / Ocre
          sky: '#38BDF8',
          purple: '#8B5CF6',
          sand: '#E6DCB8',
        }
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'sans-serif'],
        handwriting: ['"Patrick Hand"', 'cursive'],
      },
      boxShadow: {
        'brutal-sm': '2px 2px 0px #262322',
        'brutal': '4px 4px 0px #262322',
        'brutal-lg': '6px 6px 0px #262322',
        'brutal-xl': '8px 8px 0px #262322',
      }
    },
  },
  plugins: [],
}
