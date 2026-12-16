# @releaseband/vite-plugin-meta

## 0.9.0

### Minor Changes

- [#100](https://github.com/releaseband/vite-plugin-meta/pull/100) [`262c6c8`](https://github.com/releaseband/vite-plugin-meta/commit/262c6c8291f6b5e99b6387103deb6e87f0a58135) Thanks [@neymanushka](https://github.com/neymanushka)! - PNG output now defaults to RGB555 and preserves alpha precision. Set `pngRgbBits` to `5`, `6`, `7`, or `8` in the external JSON config to control RGB precision for images and generated variants, including atlas pages. Use `8` to skip RGB rounding. Originals matched by `losslessImages` always retain full RGB precision.

  Image cache keys now include PNG precision, AVIF quality, and Sharp versions. The first conversion after upgrading rebuilds cached images and generated variants, including older `@sd` AVIF files encoded at quality 50.

## 0.8.0

### Minor Changes

- [#98](https://github.com/releaseband/vite-plugin-meta/pull/98) [`8a01562`](https://github.com/releaseband/vite-plugin-meta/commit/8a01562c78b6be16ba2f045d68fee0d1bb47f0cc) Thanks [@neymanushka](https://github.com/neymanushka)! - The Vite plugin and `file-convert` now automatically load shared settings from `meta.config.json`. To use a different file, pass `metaPlugin({ configFile: 'custom.json' })` or run `file-convert --configFile custom.json`. Explicit plugin options and CLI flags take precedence over JSON settings.

  The Vite plugin now prioritizes `GAME_VERSION` over the version supplied in plugin options or JSON.

  Use AVIF quality 85 for all lossy textures, including `@sd` variants.

## 0.7.3

### Patch Changes

- [#96](https://github.com/releaseband/vite-plugin-meta/pull/96) [`dc5b6d5`](https://github.com/releaseband/vite-plugin-meta/commit/dc5b6d54c50fa567c2da8a420363577ebffcc4ba) Thanks [@neymanushka](https://github.com/neymanushka)! - await image stream completion using pipeline

## 0.7.2

### Patch Changes

- [#94](https://github.com/releaseband/vite-plugin-meta/pull/94) [`e69da2b`](https://github.com/releaseband/vite-plugin-meta/commit/e69da2bef8f760da1fcb15f9ce1e9b034d51644d) Thanks [@neymanushka](https://github.com/neymanushka)! - correctly parse CLI args

## 0.7.1

### Patch Changes

- [#92](https://github.com/releaseband/vite-plugin-meta/pull/92) [`6f439ec`](https://github.com/releaseband/vite-plugin-meta/commit/6f439ec4dd4ac2ab54a2ae73813e632c41369105) Thanks [@neymanushka](https://github.com/neymanushka)! - raise the default quality for lossy AVIF textures to 85 and keep quality at 50 for @sd textures.

## 0.7.0

### Minor Changes

- [#90](https://github.com/releaseband/vite-plugin-meta/pull/90) [`cb6ce8f`](https://github.com/releaseband/vite-plugin-meta/commit/cb6ce8ffcffa8119ef19af909cdcd333fb4632a4) Thanks [@DmitriyGolub](https://github.com/DmitriyGolub)! - add sd/md/hd spine atlas variants generation (atlasVariants)

## 0.6.3

### Patch Changes

- [#87](https://github.com/releaseband/vite-plugin-meta/pull/87) [`cb1e50b`](https://github.com/releaseband/vite-plugin-meta/commit/cb1e50b60201d39f4646e95940dd918438ff7274) Thanks [@sanshan](https://github.com/sanshan)! - Add a `#!/usr/bin/env node` shebang to the `file-convert` CLI entry point (`src/convert.ts`), which tsup now carries through to both `dist/convert.js` and `dist/convert.cjs` and marks executable. Without it, `node_modules/.bin/file-convert` fails to execute whenever pnpm links bins as bare symlinks instead of generating a wrapper script — notably under `node-linker=hoisted`, needed by Nx-migrated game/variant workspaces for `nx-game-variant-tools`' symlink-based variant layering. Only the CLI bin entry changes; the Vite plugin export (`src/index.ts`) is untouched.

## 0.6.2

### Patch Changes

- [#85](https://github.com/releaseband/vite-plugin-meta/pull/85) [`f8997a7`](https://github.com/releaseband/vite-plugin-meta/commit/f8997a7a35ac4a177e859562a1a8a34340c9e35a) Thanks [@sanshan](https://github.com/sanshan)! - Fix `resourceCache` keying so it works with an absolute `--outDir`/`publicDir` (as passed by the variant build executor), not just a short relative one. `replaceRoot` now computes the cache key via `path.relative(base, filePath)` instead of naively swapping the first path segment, which fixes an `ENOENT` in `transferFile` for absolute paths while leaving the relative-path case (all existing games) byte-for-byte unchanged.

## 0.6.1

### Patch Changes

- [#82](https://github.com/releaseband/vite-plugin-meta/pull/82) [`6bdd4c8`](https://github.com/releaseband/vite-plugin-meta/commit/6bdd4c8f42cf8138409f6b082510b999bdba47f3) Thanks [@DmitriyGolub](https://github.com/DmitriyGolub)! - Invalidate audio conversion cache when audio optimization options change.

## 0.6.0

### Minor Changes

- [#78](https://github.com/releaseband/vite-plugin-meta/pull/78) [`c39b293`](https://github.com/releaseband/vite-plugin-meta/commit/c39b2935f98cc8ebbdc16f3896db3ddfb7079562) Thanks [@DmitriyGolub](https://github.com/DmitriyGolub)! - Add configurable audio optimization options.

## 0.5.1

### Patch Changes

- [#73](https://github.com/releaseband/vite-plugin-meta/pull/73) [`a9e206d`](https://github.com/releaseband/vite-plugin-meta/commit/a9e206dcc77e1e7079768cd6a8cc5416af82e3a0) Thanks [@neymanushka](https://github.com/neymanushka)! - deps update

## 0.5.0

### Minor Changes

- [#70](https://github.com/releaseband/vite-plugin-meta/pull/70) [`314a6d4`](https://github.com/releaseband/vite-plugin-meta/commit/314a6d47a3f470f933df6e2a279ddec444f9b3cc) Thanks [@mikhailgilev](https://github.com/mikhailgilev)! - update vite, fix windows path error

### Patch Changes

- [#71](https://github.com/releaseband/vite-plugin-meta/pull/71) [`d85d38f`](https://github.com/releaseband/vite-plugin-meta/commit/d85d38fad8bc4b9d7f4b8d1b6907bd91f4f305a8) Thanks [@mikhailgilev](https://github.com/mikhailgilev)! - update pnpm install action version

## 0.4.2

### Patch Changes

- [#68](https://github.com/releaseband/vite-plugin-meta/pull/68) [`f6102e2`](https://github.com/releaseband/vite-plugin-meta/commit/f6102e216815790c79e4bd2f4a227738ea1e40c3) Thanks [@neymanushka](https://github.com/neymanushka)! - conversion speedup, animation size limit warn added

## 0.4.1

### Patch Changes

- [#66](https://github.com/releaseband/vite-plugin-meta/pull/66) [`7efa39c`](https://github.com/releaseband/vite-plugin-meta/commit/7efa39c31c50997ad056b95611ef957aa02b3828) Thanks [@neymanushka](https://github.com/neymanushka)! - lossless images as command line arg

## 0.4.0

### Minor Changes

- [#64](https://github.com/releaseband/vite-plugin-meta/pull/64) [`2a55101`](https://github.com/releaseband/vite-plugin-meta/commit/2a55101d251ff64cbe267e09529c8de76f46323f) Thanks [@neymanushka](https://github.com/neymanushka)! - lossless images option added

## 0.3.5

### Patch Changes

- [#61](https://github.com/releaseband/vite-plugin-meta/pull/61) [`624789c`](https://github.com/releaseband/vite-plugin-meta/commit/624789ce28b8648ce41597532593cb65049d1e63) Thanks [@neymanushka](https://github.com/neymanushka)! - update sharp vite and ts modules

## 0.3.4

### Patch Changes

- [#59](https://github.com/releaseband/vite-plugin-meta/pull/59) [`f55d927`](https://github.com/releaseband/vite-plugin-meta/commit/f55d927100c0752e021b1e22e4bae936ecc63bf1) Thanks [@ksv90](https://github.com/ksv90)! - exclude option added

## 0.3.3

### Patch Changes

- [#57](https://github.com/releaseband/vite-plugin-meta/pull/57) [`d55c0bf`](https://github.com/releaseband/vite-plugin-meta/commit/d55c0bfec99fd55cffa929aa08aeeee85da95195) Thanks [@ksv90](https://github.com/ksv90)! - video ext bug fixed

## 0.3.2

### Patch Changes

- [#55](https://github.com/releaseband/vite-plugin-meta/pull/55) [`0a0c07a`](https://github.com/releaseband/vite-plugin-meta/commit/0a0c07afce3c05a17028586acdd1b33b698d424a) Thanks [@ksv90](https://github.com/ksv90)! - video path bud fixed

## 0.3.1

### Patch Changes

- [#53](https://github.com/releaseband/vite-plugin-meta/pull/53) [`e982ba8`](https://github.com/releaseband/vite-plugin-meta/commit/e982ba8145ea5c7c707f3ae616a566456f8f6279) Thanks [@ksv90](https://github.com/ksv90)! - flag libopus fixed

## 0.3.0

### Minor Changes

- [#51](https://github.com/releaseband/vite-plugin-meta/pull/51) [`d25dbc0`](https://github.com/releaseband/vite-plugin-meta/commit/d25dbc0f5daa82b09d15dd3f2ba5a357c2789bcc) Thanks [@ksv90](https://github.com/ksv90)! - video convert added

## 0.2.0

### Minor Changes

- [#48](https://github.com/releaseband/vite-plugin-meta/pull/48) [`ae19f2f`](https://github.com/releaseband/vite-plugin-meta/commit/ae19f2ff11c3ff413089ff60224a16b12655c310) Thanks [@ksv90](https://github.com/ksv90)! - gif convert added

### Patch Changes

- [#50](https://github.com/releaseband/vite-plugin-meta/pull/50) [`288ff85`](https://github.com/releaseband/vite-plugin-meta/commit/288ff85104c3b9c4417b9cf3983c90ff433432df) Thanks [@ksv90](https://github.com/ksv90)! - path bug fixed

## 0.1.8

### Patch Changes

- [#46](https://github.com/releaseband/vite-plugin-meta/pull/46) [`a55a00d`](https://github.com/releaseband/vite-plugin-meta/commit/a55a00dde89a138153a5c82c917b279cda343816) Thanks [@ksv90](https://github.com/ksv90)! - sep added

## 0.1.7

### Patch Changes

- [#44](https://github.com/releaseband/vite-plugin-meta/pull/44) [`9005436`](https://github.com/releaseband/vite-plugin-meta/commit/9005436e88fdf187954fafdc9eeceb5cfe4f825d) Thanks [@ksv90](https://github.com/ksv90)! - config return

## 0.1.6

### Patch Changes

- [#42](https://github.com/releaseband/vite-plugin-meta/pull/42) [`10808f0`](https://github.com/releaseband/vite-plugin-meta/commit/10808f04096d0d27cee718b640f3d3c99f9818d7) Thanks [@ksv90](https://github.com/ksv90)! - config moved to public folder

## 0.1.5

### Patch Changes

- [#40](https://github.com/releaseband/vite-plugin-meta/pull/40) [`0aa31ef`](https://github.com/releaseband/vite-plugin-meta/commit/0aa31ef7b8f825638fe27f1ff4eed42cc87cd048) Thanks [@ksv90](https://github.com/ksv90)! - names changed

## 0.1.4

### Patch Changes

- [#38](https://github.com/releaseband/vite-plugin-meta/pull/38) [`2600203`](https://github.com/releaseband/vite-plugin-meta/commit/260020392b20b7ad23fa87726aecbe107e8c2808) Thanks [@ksv90](https://github.com/ksv90)! - complete convert fixed

## 0.1.3

### Patch Changes

- [#36](https://github.com/releaseband/vite-plugin-meta/pull/36) [`c45210e`](https://github.com/releaseband/vite-plugin-meta/commit/c45210e5b4b1d055d81fe2217d07a72e384af8a1) Thanks [@ksv90](https://github.com/ksv90)! - option log

## 0.1.2

### Patch Changes

- [#34](https://github.com/releaseband/vite-plugin-meta/pull/34) [`7e47c09`](https://github.com/releaseband/vite-plugin-meta/commit/7e47c0980c86345013aadbfb9352b4d959c627b5) Thanks [@ksv90](https://github.com/ksv90)! - log added

## 0.1.1

### Patch Changes

- [#32](https://github.com/releaseband/vite-plugin-meta/pull/32) [`e2d98c3`](https://github.com/releaseband/vite-plugin-meta/commit/e2d98c337beef51fbbad5fa55c06ade0b24aba4f) Thanks [@ksv90](https://github.com/ksv90)! - select files log added

## 0.1.0

### Minor Changes

- [#30](https://github.com/releaseband/vite-plugin-meta/pull/30) [`afbea9f`](https://github.com/releaseband/vite-plugin-meta/commit/afbea9fa4a9a819b067ff2c489d2ff8489f13044) Thanks [@ksv90](https://github.com/ksv90)! - file storage added

## 0.0.12

### Patch Changes

- [#25](https://github.com/releaseband/vite-plugin-meta/pull/25) [`8852f8d`](https://github.com/releaseband/vite-plugin-meta/commit/8852f8d583965849d052a069ee18359ec7c28124) Thanks [@ksv90](https://github.com/ksv90)! - ffprobe changed

## 0.0.11

### Patch Changes

- [#23](https://github.com/releaseband/vite-plugin-meta/pull/23) [`33a3334`](https://github.com/releaseband/vite-plugin-meta/commit/33a3334aac3cbd7718d237b18f1ae18a2cabd0c3) Thanks [@ksv90](https://github.com/ksv90)! - exec command removed

## 0.0.10

### Patch Changes

- [#21](https://github.com/releaseband/vite-plugin-meta/pull/21) [`50baae6`](https://github.com/releaseband/vite-plugin-meta/commit/50baae62d2498771a1baba39fb346f43e72bcf23) Thanks [@ksv90](https://github.com/ksv90)! - chunk stream changed

## 0.0.9

### Patch Changes

- [#18](https://github.com/releaseband/vite-plugin-meta/pull/18) [`d6cc1da`](https://github.com/releaseband/vite-plugin-meta/commit/d6cc1daa737b2791eaf0753184b4332667bb547b) Thanks [@ksv90](https://github.com/ksv90)! - work through binary file

## 0.0.8

### Patch Changes

- [#16](https://github.com/releaseband/vite-plugin-meta/pull/16) [`6fae57c`](https://github.com/releaseband/vite-plugin-meta/commit/6fae57c7458700c26fde52ec4d8fd04d20547b4d) Thanks [@ksv90](https://github.com/ksv90)! - get audio duration with readstream

## 0.0.7

### Patch Changes

- [#14](https://github.com/releaseband/vite-plugin-meta/pull/14) [`e8197f4`](https://github.com/releaseband/vite-plugin-meta/commit/e8197f4d24cd88ff25b18e3686e4360449012b55) Thanks [@ksv90](https://github.com/ksv90)! - prod flag changed

## 0.0.6

### Patch Changes

- [#12](https://github.com/releaseband/vite-plugin-meta/pull/12) [`fb164f7`](https://github.com/releaseband/vite-plugin-meta/commit/fb164f71a2e85cd75c034a386d7fcea5d7a27273) Thanks [@ksv90](https://github.com/ksv90)! - sharp cache disabled

## 0.0.5

### Patch Changes

- [#10](https://github.com/releaseband/vite-plugin-meta/pull/10) [`36e8d20`](https://github.com/releaseband/vite-plugin-meta/commit/36e8d2020fef449ade78e9f7a5f0c9744b72e244) Thanks [@ksv90](https://github.com/ksv90)! - common js module added

## 0.0.4

### Patch Changes

- [#8](https://github.com/releaseband/vite-plugin-meta/pull/8) [`760ee75`](https://github.com/releaseband/vite-plugin-meta/commit/760ee75e8d63bb4cf4156715a3e060e36efac0d8) Thanks [@ksv90](https://github.com/ksv90)! - vite version fixed

## 0.0.3

### Patch Changes

- [#6](https://github.com/releaseband/vite-plugin-meta/pull/6) [`78839bc`](https://github.com/releaseband/vite-plugin-meta/commit/78839bcd7d61cd14717bc4b5fde0b54bbe0d387b) Thanks [@ksv90](https://github.com/ksv90)! - es module changed

## 0.0.2

### Patch Changes

- [#2](https://github.com/releaseband/vite-plugin-meta/pull/2) [`5e10e42`](https://github.com/releaseband/vite-plugin-meta/commit/5e10e4284f121441abe46685db5b87e0f26cac72) Thanks [@ksv90](https://github.com/ksv90)! - changeset
