import { describe, expect, it } from 'vitest';

import { pageFormats } from './resizeImage';
import { Ext } from './types';
import { getAtlasPageNames, scaleAtlas, variantFileName } from './atlasVariants';
import { findMissingVariants, isVariantFile } from './variantsCheck';

const atlas4 = [
	'symbols.png',
	'size:3224,3224',
	'filter:Linear,Linear',
	'sprites/Asset',
	'bounds:2568,2792,592,430',
	'offsets:14,10,620,450',
	'sprites/edge',
	'bounds:3221,0,3,3',
	'rotated',
	'bounds:3000,100,224,100',
	'rotate:90',
	'',
	'symbols_2.png',
	'size:1001,513',
	'pma:true',
	'glow',
	'bounds:0,0,1001,513',
	'',
].join('\n');

const atlas3 = [
	'',
	'logo.png',
	'size: 1024,512',
	'format: RGBA8888',
	'filter: Linear,Linear',
	'repeat: none',
	'logo',
	'  rotate: false',
	'  xy: 2, 2',
	'  size: 600, 300',
	'  orig: 610, 310',
	'  offset: 5, 5',
	'  index: -1',
	'',
].join('\n');

describe('atlas variants', () => {
	it('names variant files', () => {
		expect(variantFileName('symbols.atlas', 'sd')).toBe('symbols@sd.atlas');
		expect(variantFileName('a.b.png', 'md')).toBe('a.b@md.png');
	});

	it('scales spine 4.x atlas and renames pages', () => {
		const { text, pages } = scaleAtlas(atlas4, 0.5, 'sd');
		expect(pages).toEqual([
			{
				source: 'symbols.png',
				target: 'symbols@sd.png',
				width: 1612,
				height: 1612,
				pma: false,
			},
			{
				source: 'symbols_2.png',
				target: 'symbols_2@sd.png',
				width: 501,
				height: 257,
				pma: true,
			},
		]);
		const lines = text.split('\n');
		expect(lines[0]).toBe('symbols@sd.png');
		expect(lines).toContain('size:1612,1612');
		expect(lines).toContain('bounds:1284,1396,296,215');
		expect(lines).toContain('offsets:7,5,310,225');
		expect(lines).toContain('symbols_2@sd.png');
		expect(lines).toContain('bounds:0,0,501,257');
		expect(lines).toContain('filter:Linear,Linear');
		expect(text.endsWith('\n')).toBe(true);
	});

	it('keeps every region inside the scaled page', () => {
		[0.5, 0.75, 0.33].forEach((scale) => {
			const { text, pages } = scaleAtlas(atlas4, scale, 'x');
			const [page] = pages;
			let rotated = false;
			const lines = text.split('\n');
			lines.forEach((line, index) => {
				if (!line.startsWith('bounds:')) return;
				rotated = lines[index + 1] === 'rotate:90';
				const [x = 0, y = 0, w = 0, h = 0] = line.slice(7).split(',').map(Number);
				const [packedW, packedH] = rotated ? [h, w] : [w, h];
				const limit =
					index < lines.indexOf('symbols_2@x.png') || lines.indexOf('symbols_2@x.png') < 0 ? page : pages[1];
				expect(w).toBeGreaterThan(0);
				expect(h).toBeGreaterThan(0);
				expect(x + packedW).toBeLessThanOrEqual(limit!.width);
				expect(y + packedH).toBeLessThanOrEqual(limit!.height);
			});
		});
	});

	it('swaps packed size for rotated regions', () => {
		const { text } = scaleAtlas(atlas4, 0.5, 'sd');
		expect(text).toContain('rotated\nbounds:1500,50,112,50\nrotate:90');
	});

	it('scales spine 3.x atlas', () => {
		const { text, pages } = scaleAtlas(atlas3, 0.5, 'sd');
		expect(pages[0]).toMatchObject({
			target: 'logo@sd.png',
			width: 512,
			height: 256,
		});
		expect(text).toContain('size: 512,256');
		expect(text).toContain('  xy: 1, 1');
		expect(text).toContain('  size: 300, 150');
		expect(text).toContain('  orig: 305, 155');
		expect(text).toContain('  offset: 3, 3');
		expect(text).toContain('  index: -1');
		expect(text).toContain('format: RGBA8888');
	});

	it('lists page names', () => {
		expect(getAtlasPageNames(atlas4)).toEqual(['symbols.png', 'symbols_2.png']);
		expect(getAtlasPageNames(atlas3)).toEqual(['logo.png']);
	});
});

describe('variant safety', () => {
	it('detects variant files', () => {
		expect(isVariantFile('animations/posters/posters@md.atlas')).toBe(true);
		expect(isVariantFile('animations\\posters\\posters@sd.atlas')).toBe(true);
		expect(isVariantFile('animations/posters/posters.atlas')).toBe(false);
	});

	const config = {
		spineAnimations: [
			{ url: 'animations/bg/background.json', variants: true },
			{ url: 'animations/symbols/symbols.json', variants: true },
			{ url: 'animations/logo/logo.json', atlasFile: 'logo_atlas.atlas', variants: true },
			'animations/plain/plain.json',
		],
		spritesheets: [{ url: 'sheets/coins.json', variants: true }],
	};
	const atlases: Record<string, string> = {
		'animations/bg/background@hd.atlas': 'background.png\nsize:100,100\n',
		'animations/bg/background@sd.atlas': 'background@sd.png\nsize:50,50\n',
		'animations/symbols/symbols@hd.atlas': 'symbols.png\nsize:100,100\n',
		'animations/logo/logo_atlas@hd.atlas': 'logo.jpg\nsize:100,100\n',
		'animations/logo/logo_atlas@sd.atlas': 'logo@sd.jpg\nsize:50,50\n',
	};
	const images = ['background', 'background@sd', 'symbols'].flatMap((name) =>
		['.png', '.webp', '.avif'].map((ext) => `animations/${name.startsWith('symbols') ? 'symbols' : 'bg'}/${name}${ext}`)
	);
	const files = new Set([
		...Object.keys(atlases),
		...images,
		'animations/logo/logo.jpg',
		'animations/logo/logo@sd.jpg',
		'sheets/coins@hd.json',
		'sheets/coins@sd.json',
	]);
	const read = (file: string) => atlases[file] ?? '';

	it('finds assets with variants: true but without @hd/@sd files', () => {
		expect(findMissingVariants([config], (file) => files.has(file), read)).toEqual([
			'animations/symbols/symbols.json → @sd',
		]);
	});

	it('finds missing variant pages', () => {
		const withoutPage = new Set([...files].filter((file) => file !== 'animations/bg/background@sd.avif'));
		expect(findMissingVariants([config], (file) => withoutPage.has(file), read)).toContain(
			'animations/bg/background.json → animations/bg/background@sd.avif'
		);
	});

	it('finds an atlas used with and without variants', () => {
		const mixed = { spineAnimations: [...config.spineAnimations, 'animations/bg/background.json'] };
		expect(findMissingVariants([mixed], (file) => files.has(file), read)).toContain(
			'animations/bg/background.json → атлас подключён и с variants, и без'
		);
	});

	it('keeps jpg pages as jpg', () => {
		expect(pageFormats([Ext.avif, Ext.webp, Ext.png], '.jpg')).toEqual([Ext.avif, Ext.webp, Ext.jpg]);
		expect(pageFormats([Ext.avif, Ext.webp, Ext.png], '.png')).toEqual([Ext.avif, Ext.webp, Ext.png]);
	});
});
