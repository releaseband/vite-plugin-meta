import { describe, expect, it } from 'vitest';

import { compareAtlasVariants } from '../src/variantsConsistency';
import { findMissingVariants } from '../src/variantsCheck';

const atlas = (scale: number, regions: Record<string, [number, number]>) =>
	[
		'posters.png',
		`size:${1024 * scale},${1024 * scale}`,
		...Object.entries(regions).flatMap(([name, [w, h]]) => [
			name,
			`bounds:0,0,${Math.round(w * scale)},${Math.round(h * scale)}`,
		]),
	].join('\n');

describe('artist variants', () => {
	const hd = atlas(1, { big_win: [400, 200], mega_win: [420, 210], coin: [64, 64] });

	it('accepts a variant exported from the same art', () => {
		expect(compareAtlasVariants(hd, atlas(0.5, { big_win: [400, 200], mega_win: [420, 210], coin: [64, 64] }))).toEqual(
			[]
		);
	});

	it('flags a stale variant after the hd art changed', () => {
		const sd = atlas(0.5, { big_win: [400, 200], mega_win: [300, 300], old_frame: [64, 64] });
		expect(compareAtlasVariants(hd, sd)).toEqual([
			'нет регионов из hd: coin',
			'лишние регионы, которых нет в hd: old_frame',
			'пропорции не совпадают с hd: mega_win',
		]);
	});

	it('fails the build check for a stale artist @sd', () => {
		const config = { spineAnimations: [{ url: 'animations/posters/posters.json', variants: true }] };
		const files: Record<string, string> = {
			'animations/posters/posters@hd.atlas': hd,
			'animations/posters/posters@sd.atlas': atlas(0.5, { big_win: [400, 200], mega_win: [420, 210] }),
		};
		const problems = findMissingVariants(
			[config],
			(file) => file in files || /\.(png|webp|avif)$/.test(file),
			(file) => files[file] ?? ''
		);
		expect(problems).toEqual(['animations/posters/posters.json → @sd: нет регионов из hd: coin']);
	});
});
