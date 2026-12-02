import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { processImageVariants } from '../src/imageVariants';
import { getImageSize } from '../src/resizeImage';
import { Ext } from '../src/types';
import { findMissingVariants } from '../src/variantsCheck';

describe('image variants', () => {
	it('makes a half-size copy in every format', async () => {
		const dir = mkdtempSync(path.join(tmpdir(), 'image-'));
		const image = path.join(dir, 'bg.png');
		await sharp({ create: { width: 101, height: 60, channels: 4, background: '#2050a0' } })
			.png()
			.toFile(image);

		const files = await processImageVariants({
			imagePath: image,
			outputDir: path.join(dir, 'out'),
			scales: [{ name: 'sd', scale: 0.5 }],
			formats: [Ext.avif, Ext.webp, Ext.png],
			filesHash: {},
			hashKey: 'bg',
		});

		expect(files.map((file) => path.basename(file))).toEqual(['bg@sd.avif', 'bg@sd.webp', 'bg@sd.png']);
		expect(await getImageSize(path.join(dir, 'out', 'bg@sd.png'))).toEqual({ width: 51, height: 30 });
	});

	it('skips a variant the artist already exported', async () => {
		const dir = mkdtempSync(path.join(tmpdir(), 'image-'));
		const image = path.join(dir, 'bg.png');
		await sharp({ create: { width: 20, height: 20, channels: 4, background: '#000' } })
			.png()
			.toFile(image);
		writeFileSync(path.join(dir, 'bg@sd.png'), '');

		const files = await processImageVariants({
			imagePath: image,
			outputDir: path.join(dir, 'out'),
			scales: [{ name: 'sd', scale: 0.5 }],
			formats: [Ext.png],
			filesHash: {},
			hashKey: 'bg',
		});

		expect(files).toEqual([]);
	});
});

describe('game-wide variants flag', () => {
	const config = {
		variants: true,
		textures: { bg: 'textures/bg.png', mask: { url: 'textures/mask.png', variants: false } },
		spineAnimations: ['animations/logo/logo.json'],
		bitmapFonts: ['fonts/digits.fnt'],
	};

	it('checks every asset except the ones opted out', () => {
		expect(
			findMissingVariants(
				[config],
				() => false,
				() => ''
			)
		).toEqual([
			'animations/logo/logo.json → @hd',
			'animations/logo/logo.json → @sd',
			'textures/bg.png → textures/bg@sd.avif',
			'textures/bg.png → textures/bg@sd.webp',
			'textures/bg.png → textures/bg@sd.png',
		]);
	});
});
