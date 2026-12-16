---
"@releaseband/vite-plugin-meta": minor
---

PNG output now defaults to RGB555 and preserves alpha precision. Set `pngRgbBits` to `5`, `6`, `7`, or `8` in the external JSON config to control RGB precision for images and generated variants, including atlas pages. Use `8` to skip RGB rounding. Originals matched by `losslessImages` always retain full RGB precision.

Image cache keys now include PNG precision, AVIF quality, and Sharp versions. The first conversion after upgrading rebuilds cached images and generated variants, including older `@sd` AVIF files encoded at quality 50.
