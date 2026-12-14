# filispeen.github.io

Static personal portfolio with an interactive WebGL ASCII ocean wave shader (automatic Canvas 2D fallback), bilingual localization (`EN | UK`), and keyboard-driven TUI project catalog. Works directly on GitHub Pages or via `npm run build`.

## Configuration (`src/config.js`)

All shader and theme options live in `SITE_CONFIG` inside `src/config.js`:

```js
export const SITE_CONFIG = {
  charset: 'ascii',        // 'ascii' | 'blocks' | 'braille'
  tint: 'amber',           // preset or any custom color
  animateWaves: true,      // true | false
  showStats: true,         // WEBGL // cols×rows // FPS in header
  defaultLang: 'en',       // 'en' | 'uk'
  wavePhysics: {
    damping: 0.982,
    propagation: 0.22,
    moveForce: 0.65,
    clickForce: 1.35,
    clickRadius: 0.045,
  },
};
```

### Supported `tint` formats

`parseTintColor()` automatically resolves WCAG 2.1 button contrast (`--accent-fg`) for any color:

- Presets: `'amber'`, `'green'`, `'cyan'`
- Hex: `'#ff5500'`, `'ff5500'`, `'#f50'`
- CSS RGB: `'rgb(255, 80, 120)'`, `'rgba(86, 184, 204, 0.9)'`
- Numeric string: `'255, 85, 0'`
- Arrays: `[255, 85, 0]` or normalized `[1.0, 0.33, 0.0]`

### DevTools Runtime Helper

```js
window.FILISPEEN_SHADER.setTint('#2244ff');
window.FILISPEEN_SHADER.setCharset('braille');
window.FILISPEEN_SHADER.setWaves(true);
window.FILISPEEN_SHADER.triggerClickWave(0.5, 0.5);
```

## GitHub Pages CD

`.github/workflows/deploy.yml` automatically verifies syntax, runs unit tests, builds `./dist` with `.nojekyll`, and deploys to GitHub Pages on every push to `main` (or manual dispatch). Enable **Settings → Pages → Source: GitHub Actions** once in the repository settings.
