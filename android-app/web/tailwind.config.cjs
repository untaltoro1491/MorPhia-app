const path = require('path');
const out = path.join(__dirname, '../android/app/src/main/assets/www');
module.exports = {
  darkMode: 'class',
  content: [path.join(out, 'index.html'), path.join(out, 'liquid.js')],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'sans-serif'], mono: ['Inter', 'sans-serif'] },
      colors: {
        obsidian: '#07131a', panel: '#0d1c26', panelHover: '#152a36',
        neonCyan: '#2ee6cf', neonGreen: '#4ade80', neonMagenta: '#ff6b8b',
        neonAmber: '#ffc24b', neonPurple: '#b197fc',
      },
    },
  },
};
