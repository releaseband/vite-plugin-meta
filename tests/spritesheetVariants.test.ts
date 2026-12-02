import { describe, expect, it } from 'vitest';

import { scaleSpritesheet } from '../src/spritesheetVariants';
import { findMissingVariants } from '../src/variantsCheck';

const sheet = {
	frames: {
		coin: {
			frame: { x: 643, y: 0, w: 307, h: 270 },
			rotated: false,
			trimmed: true,
			spriteSourceSize: { x: 43, y: 61, w: 307, h: 270 },
			sourceSize: { w: 368, h: 368 },
		},
		bar: {
			frame: { x: 10, y: 400, w: 41, h: 6 },
			rotated: true,
			trimmed: false,
			spriteSourceSize: { x: 0, y: 0, w: 41, h: 6 },
			sourceSize: { w: 41, h: 6 },
		},
	},
	meta: { image: 'symbols.png', size: { w: 973, h: 1479 }, scale: '1' },
};

describe('spritesheet variants', () => {
	it('halves the sheet and keeps on-screen sizes through meta.scale', () => {
		const { text, pages } = scaleSpritesheet(JSON.stringify(sheet), 0.5, 'sd');
		const scaled = JSON.parse(text) as typeof sheet;

		expect(scaled.meta).toMatchObject({ image: 'symbols@sd.png', size: { w: 487, h: 740 }, scale: '0.5' });
		Object.entries(sheet.frames).forEach(([name, frame]) => {
			const { sourceSize } = scaled.frames[name as keyof typeof sheet.frames];
			expect(Math.abs(sourceSize.w / 0.5 - frame.sourceSize.w)).toBeLessThanOrEqual(1);
			expect(Math.abs(sourceSize.h / 0.5 - frame.sourceSize.h)).toBeLessThanOrEqual(1);
		});
		expect(pages[0]?.regions).toContainEqual({
			from: { x: 10, y: 400, width: 6, height: 41 },
			to: { x: 5, y: 200, width: 3, height: 21 },
		});
	});

	it('finds a missing spritesheet image', () => {
		const config = { spritesheets: [{ url: 'sheets/symbols.json', variants: true }] };
		const files = new Set(['sheets/symbols@hd.json', 'sheets/symbols@sd.json', 'sheets/symbols.png']);
		const read = (file: string) =>
			JSON.stringify({
				...sheet,
				meta: { ...sheet.meta, image: file.includes('@sd') ? 'symbols@sd.png' : 'symbols.png' },
			});

		expect(
			findMissingVariants([config], (file) => files.has(file) || file.startsWith('sheets/symbols.'), read)
		).toEqual([
			'sheets/symbols.json → sheets/symbols@sd.avif',
			'sheets/symbols.json → sheets/symbols@sd.webp',
			'sheets/symbols.json → sheets/symbols@sd.png',
		]);
	});
});
