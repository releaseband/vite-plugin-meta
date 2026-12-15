---
"@releaseband/vite-plugin-meta": minor
---

The Vite plugin and `file-convert` now automatically load shared settings from `meta.config.json`. To use a different file, pass `metaPlugin({ configFile: 'custom.json' })` or run `file-convert --configFile custom.json`. Explicit plugin options and CLI flags take precedence over JSON settings.

Use AVIF quality 85 for all lossy textures, including `@sd` variants.
