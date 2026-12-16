import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';

import { resolveOptions } from '../src/config';
import MetaPlugin from '../src/MetaPlugin';
import { convertImage } from '../src/processes';
import { resizeImage } from '../src/resizeImage';
import { Ext, Names } from '../src/types';
import { createProject } from './utils';

const pixel = Buffer.from([128, 64, 255, 137]);
const raw = { width: 1, height: 1, channels: 4 } as const;

it('rebuilds originals and variants when the JSON precision changes', async () => {
	const { root, write } = createProject();
	const publicDir = path.join(root, 'public');
	const storageDir = path.join(root, 'cache');
	await mkdir(publicDir);
	await sharp(pixel, { raw }).png().toFile(path.join(publicDir, 'pixel.png'));
	await copyFile(path.join(publicDir, 'pixel.png'), path.join(publicDir, 'page.png'));
	write('public/sprites.atlas', 'page.png\nsize:1,1\nsprite\nbounds:0,0,1,1');
	const cases = [
		{ pngRgbBits: undefined, expected: [132, 66, 255, 137] },
		{ pngRgbBits: 6, expected: [130, 65, 255, 137] },
		{ pngRgbBits: 7, expected: [129, 64, 255, 137] },
		{ pngRgbBits: 8, expected: [128, 64, 255, 137] },
		{ pngRgbBits: 5, expected: [132, 66, 255, 137] },
	];
	for (const { pngRgbBits, expected } of cases) {
		const config = { pngRgbBits, storageDir, atlasVariants: ['public/'], losslessImages: ['page.png'] };
		write('meta.config.json', JSON.stringify(config));
		const plugin = new MetaPlugin(resolveOptions(root, undefined, {}));
		await plugin.convertProcess(publicDir);
		const original = path.join(storageDir, 'pixel.png');
		const variant = path.join(storageDir, Names.variantsDir, 'pixel@sd.png');
		const page = path.join(storageDir, Names.variantsDir, 'page@sd.png');
		expect(await sharp(original).raw().toBuffer()).toEqual(Buffer.from(expected));
		expect(await sharp(variant).raw().toBuffer()).toEqual(Buffer.from(expected));
		expect(await sharp(page).raw().toBuffer()).toEqual(Buffer.from(expected));
		expect(await sharp(path.join(storageDir, 'page.png')).raw().toBuffer()).toEqual(pixel);
	}
});

it('uses RGB555 for PNG only and preserves full precision in lossless mode', async () => {
	const dir = await mkdtemp(path.join(tmpdir(), 'png-'));
	try {
		const input = path.join(dir, 'pixel.png');
		const output = path.join(dir, 'out');
		await mkdir(output);
		const png = path.join(output, 'pixel.png');
		await sharp(pixel, { raw }).png().toFile(input);
		await convertImage(input, dir, output);
		expect(await sharp(png).raw().toBuffer()).toEqual(Buffer.from([132, 66, 255, 137]));
		await convertImage(input, dir, output, { isLossLess: true });
		expect(await sharp(png).raw().toBuffer()).toEqual(pixel);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

it('limits rounded premultiplied colours to alpha in resized PNGs', async () => {
	const dir = await mkdtemp(path.join(tmpdir(), 'pma-'));
	try {
		const input = path.join(dir, 'page.png');
		const output = path.join(dir, 'variant.png');
		await sharp(Buffer.from([128, 64, 0, 128]), { raw }).png().toFile(input);
		await resizeImage(input, output, raw.width, raw.height, [Ext.png], { pma: true });
		expect(await sharp(output).raw().toBuffer()).toEqual(Buffer.from([128, 66, 0, 128]));
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
