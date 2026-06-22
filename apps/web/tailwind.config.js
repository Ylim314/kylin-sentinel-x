/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'Microsoft YaHei', 'Arial', 'sans-serif']
      },
      colors: {
        sentinel: {
          ink: '#101828',
          muted: '#667085',
          line: '#d8e2ef',
          panel: '#ffffff',
          canvas: '#f3f7fb',
          green: '#16a34a',
          red: '#dc2626',
          amber: '#d97706',
          cyan: '#2563eb'
        }
      }
    }
  },
  plugins: []
}
