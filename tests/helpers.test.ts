import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { getAvifQuality, replaceRoot } from '../src/helpers';

describe('getAvifQuality', () => {
	const avifQualityCases = [
		['textures/bg.png', 85],
		['animations/spine/page@hd.png', 85],
		['sheets/page@md.jpg', 85],
		['textures/bg@sd.png', 50],
		['animations/spine/page_2@sd.png', 50],
		['sheets/page@sd.jpg', 50],
		['textures@sd/bg.png', 85],
	] as const;

	it.each(avifQualityCases)('selects the AVIF quality for %s', (file, quality) =>
		expect(getAvifQuality(file)).toBe(quality),
	);
});

describe('replaceRoot', () => {
	it('keeps the previous behaviour for a short relative base/filePath (existing games)', () => {
		const base = 'build';
		const filePath = path.join('build', 'animations', 'bg.png');

		expect(replaceRoot(filePath, base, 'resourceCache', path.sep)).toBe(
			path.join('resourceCache', 'animations', 'bg.png'),
		);
	});

	it('keeps the previous behaviour for a file directly inside base (no nested folders)', () => {
		const filePath = path.join('build', 'bg.png');

		expect(replaceRoot(filePath, 'build', 'resourceCache', path.sep)).toBe(path.join('resourceCache', 'bg.png'));
	});

	it('resolves correctly for an absolute base/filePath (variant build --outDir)', () => {
		const base = path.join(path.sep, 'tmp', 'absolute-dist-target');
		const filePath = path.join(base, 'animations', 'bg.png');

		expect(replaceRoot(filePath, base, 'resourceCache', path.sep)).toBe(
			path.join('resourceCache', 'animations', 'bg.png'),
		);
	});

	it('throws for an empty filePath', () => {
		expect(() => replaceRoot('', 'build', 'resourceCache', path.sep)).toThrow();
	});
});
