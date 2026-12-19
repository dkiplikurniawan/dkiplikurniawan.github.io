/**
 * Tailwind utilities for index.html, compiled to assets/tailwind.css (no runtime CDN).
 * After adding or changing Tailwind classes in index.html or script.js, rebuild with:
 *   npx -p tailwindcss@3 -p @tailwindcss/forms tailwindcss -i assets/tailwind.src.css -o assets/tailwind.css --minify
 */
module.exports = {
  content: ['./index.html', './script.js'],
  theme: {
    extend: {
      colors: {
        surface: '#FBF9F5', 'surface-subtle': '#F5F3EF',
        'dark-base': '#0c0d0e', 'dark-surface': '#121316', 'dark-elevated': '#1a1b1e',
        'hairline-light': 'rgba(0,0,0,0.08)', 'hairline-dark': 'rgba(255,255,255,0.1)',
        charcoal: '#18181B',
      },
      fontFamily: { headline: ['Outfit', 'sans-serif'], body: ['Hanken Grotesk', 'sans-serif'], serif: ['Cormorant Garamond', 'serif'] },
      maxWidth: { container: '1280px' },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
