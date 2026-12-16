import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { resolveOptions } from '../src/config';
import { createProject } from './utils';

const defaultFile = 'meta.config.json';

function expectLoadError(root: string, configFile?: string) {
	const file = path.resolve(root, configFile ?? defaultFile);
	try {
		resolveOptions(root, configFile, {});
	} catch (error) {
		if (!(error instanceof Error)) throw error;
		expect(error.name).toBe('Error');
		expect(error.message).toContain(`Cannot load meta config "${file}": `);
		return error;
	}
	throw new Error(`Expected loading "${file}" to fail`);
}

describe('config file loading', () => {
	it('takes PNG precision exclusively from the selected JSON file', () => {
		const { root, write } = createProject();
		write('custom.json', '{"pngRgbBits":7}');
		const overrides = { convert: true, pngRgbBits: 6 };
		expect(resolveOptions(root, 'custom.json', overrides).pngRgbBits).toBe(7);
		expect(resolveOptions(root, undefined, overrides).pngRgbBits).toBeUndefined();
	});

	it('allows a missing implicit config but requires the same file when explicitly selected', () => {
		const { root } = createProject();
		expect(resolveOptions(root, undefined, { convert: false })).toMatchObject({ convert: false });
		const error = expectLoadError(root, defaultFile);
		expect(error.cause).toMatchObject({ code: 'ENOENT', path: path.join(root, defaultFile) });
	});

	it('does not fall back to the default file when the selected file is missing', () => {
		const { root, write } = createProject();
		write(defaultFile, '{}');
		expect(expectLoadError(root, 'missing.json').cause).toMatchObject({ code: 'ENOENT' });
	});

	it.each(['', '  '])('rejects a blank configFile %j before reading a file', (file) => {
		const { root } = createProject();
		expect(() => resolveOptions(root, file, {})).toThrow(/^configFile requires a file path$/);
	});

	it.each(['', '{', '{"convert":true,}'])('preserves the JSON syntax error for %j', (json) => {
		const { root, write } = createProject();
		write(defaultFile, json);
		const error = expectLoadError(root);
		expect(error.cause).toBeInstanceOf(SyntaxError);
		expect(error.message).toContain(String(error.cause));
	});

	it('parses UTF-8 with a BOM and preserves nested values, lists and false flags', () => {
		const { root, write } = createProject();
		const options = {
			convert: false,
			audioDuration: false,
			exclude: ['текстуры/фон.png'],
			losslessImages: ['public/background'],
			pngRgbBits: 6,
			atlasVariants: ['public/animations'],
			atlasVariantScales: [{ name: 'sd', scale: 0.5 }],
			audioOptimization: { m4aBitrate: '96k', mp3Quality: 0, channels: 2 },
		};
		write(defaultFile, '\uFEFF' + JSON.stringify(options));
		expect(resolveOptions(root, undefined, {})).toEqual(options);
	});

	it('replaces the default file, then applies explicit overrides including empty lists and zero', () => {
		const { root, write } = createProject();
		write(defaultFile, '{"version":"default"}');
		write('custom.json', JSON.stringify({
			exclude: ['skip.png'],
			convert: true,
			audioOptimization: { channels: 2, mp3Quality: 5 },
		}));
		const options = resolveOptions(root, path.join(root, 'custom.json'), {
			exclude: [],
			convert: false,
			audioOptimization: { channels: undefined, mp3Quality: 0 },
		});
		expect(options).toEqual({ exclude: [], convert: false, audioOptimization: { channels: 2, mp3Quality: 0 } });
	});
});

describe('JSON schema errors', () => {
	it.each([
		['null', [], 'invalid_type'],
		['[]', [], 'invalid_type'],
		['{"storageDir":"  "}', ['storageDir'], 'invalid_string'],
		['{"convert":"false"}', ['convert'], 'invalid_type'],
		['{"exclude":"one.png"}', ['exclude'], 'invalid_type'],
		['{"losslessImages":["ok",""]}', ['losslessImages', 1], 'invalid_string'],
		['{"pngRgbBits":4}', ['pngRgbBits'], 'invalid_union'],
		['{"pngRgbBits":9}', ['pngRgbBits'], 'invalid_union'],
		['{"pngRgbBits":6.5}', ['pngRgbBits'], 'invalid_union'],
		['{"pngRgbBits":"7"}', ['pngRgbBits'], 'invalid_union'],
		['{"atlasVariants":[false]}', ['atlasVariants', 0], 'invalid_type'],
		['{"audioOptimization":null}', ['audioOptimization'], 'invalid_type'],
		['{"audioOptimization":{"channels":"2"}}', ['audioOptimization', 'channels'], 'invalid_type'],
		['{"audioOptimization":{"sampleRate":1e999}}', ['audioOptimization', 'sampleRate'], 'not_finite'],
		['{"audioOptimization":{"m4aBitrate":"96kbps"}}', ['audioOptimization', 'm4aBitrate'], 'invalid_string'],
		['{"atlasVariantScales":[{"scale":0.5}]}', ['atlasVariantScales', 0, 'name'], 'invalid_type'],
		['{"atlasVariantScales":[{"name":"sd","scale":0}]}', ['atlasVariantScales', 0, 'scale'], 'too_small'],
		['{"atlasVariantScales":[{"name":"sd","scale":1}]}', ['atlasVariantScales', 0, 'scale'], 'too_big'],
	] as const)('rejects %s with a structured Zod issue', (json, field, code) => {
		const { root, write } = createProject();
		write(defaultFile, json);
		const error = expectLoadError(root);
		expect(error.cause).toBeInstanceOf(ZodError);
		expect(error.cause).toMatchObject({ issues: [{ path: field, code }] });
		if (field.length) expect(error.message).toContain(`${field.join('.')}: `);
	});

	it('identifies unknown keys at every level in a single exception', () => {
		const { root, write } = createProject();
		write(defaultFile, JSON.stringify({
			configFile: 'other.json',
			audioOptimization: { bitrate: '96k' },
			atlasVariantScales: [{ name: 'sd', scale: 0.5, suffix: 'small' }],
		}));
		const error = expectLoadError(root);
		expect(error.cause).toBeInstanceOf(ZodError);
		expect(error.cause).toMatchObject({
			issues: expect.arrayContaining([
				expect.objectContaining({ code: 'unrecognized_keys', path: [], keys: ['configFile'] }),
				expect.objectContaining({ code: 'unrecognized_keys', path: ['audioOptimization'], keys: ['bitrate'] }),
				expect.objectContaining({ code: 'unrecognized_keys', path: ['atlasVariantScales', 0], keys: ['suffix'] }),
			]),
		});
	});
});
