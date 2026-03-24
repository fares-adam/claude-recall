import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#131315',
        surface: '#131315',
        'surface-container-lowest': '#0e0e10',
        'surface-container-low': '#1b1b1d',
        'surface-container': '#201f21',
        'surface-container-high': '#2a2a2c',
        'surface-container-highest': '#353437',
        primary: '#c0c1ff',
        'primary-container': '#8083ff',
        'on-primary-container': '#0a0a2e',
        'on-surface': '#e5e1e4',
        'on-surface-variant': '#c7c4d7',
        secondary: '#c9c3dc',
        'secondary-container': '#4a4458',
        tertiary: '#ffb95f',
        'tertiary-container': '#5c4100',
        error: '#ffb4ab',
        'error-container': '#93000a',
        outline: '#928f9e',
        'outline-variant': '#464554',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      letterSpacing: {
        headline: '-0.02em',
      },
    },
  },
  plugins: [],
}

export default config
