import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { resizeImage } from '../src/resizeImage';
import { Ext } from '../src/types';

describe('resizeImage', () => {
	it('keeps thin regions opaque at their edges', async () => {
		const dir = mkdtempSync(path.join(tmpdir(), 'resize-'));
		const input = path.join(dir, 'page.png');
		const strip = await sharp({ create: { width: 6, height: 40, channels: 4, background: '#ff2040' } })
			.png()
			.toBuffer();
		await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
			.composite([
				{ input: strip, left: 10, top: 10 },
				{ input: strip, left: 30, top: 10 },
			])
			.png()
			.toFile(input);

		const output = path.join(dir, 'page@sd.png');
		const regions = [10, 30].map((x) => ({
			from: { x, y: 10, width: 6, height: 40 },
			to: { x: x / 2, y: 5, width: 3, height: 20 },
		}));
		await resizeImage(input, output, 32, 32, [Ext.png], false, regions);

		const { data } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		const alphaAt = (x: number, y: number) => data[(y * 32 + x) * 4 + 3];
		expect([5, 6, 7, 15, 16, 17].map((x) => alphaAt(x, 15))).toEqual([255, 255, 255, 255, 255, 255]);
		expect(alphaAt(25, 15)).toBe(0);
	});
});
