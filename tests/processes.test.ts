import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Readable, Writable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { replaceRoot } from '../src/helpers';
import { convertImage } from '../src/processes';

const { createReadStream, createWriteStream } = vi.hoisted(() => {
	return { createReadStream: vi.fn(), createWriteStream: vi.fn() };
});

vi.mock('node:fs', async (importOriginal) => {
	const original = await importOriginal<typeof import('node:fs')>();
	createReadStream.mockImplementation(original.createReadStream);
	createWriteStream.mockImplementation(original.createWriteStream);
	return { ...original, createReadStream, createWriteStream };
});

// sharp does real image encoding, which isn't needed here — the thing under test is where
// convertImage writes its output (the resourceCache key), not the image conversion itself.
// clone() shares the parent's input by piping into it, mimicking sharp's own clone() semantics.
vi.mock('../src/png', () => ({ convertPng: async (image: PassThrough) => image }));
vi.mock('sharp', () => {
	function factory() {
		const source = new PassThrough();
		Object.assign(source, {
			clone: () => {
				const cloned = new PassThrough();
				Object.assign(cloned, { avif: () => cloned, webp: () => cloned });
				source.pipe(cloned);
				return cloned;
			},
		});
		return source;
	}
	factory.cache = () => undefined;
	return { default: factory };
});

describe('convertImage cache keying with an absolute outDir/publicDir (PRO-2921)', () => {
	let originalCwd: string;
	let tmpRoot: string;

	beforeEach(() => {
		originalCwd = process.cwd();
		tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vite-plugin-meta-'));
		process.chdir(tmpRoot);
	});

	afterEach(() => {
		process.chdir(originalCwd);
		fs.rmSync(tmpRoot, { recursive: true, force: true });
	});

	it('writes the converted asset to the exact key transferProcess looks it up at', async () => {
		// storageDir stays a short relative name (the real default), only publicDir/outDir
		// becomes absolute — matching what the nx-game-variant-tools build executor passes.
		const publicDir = path.join(tmpRoot, 'absolute-dist-target');
		const storageDir = 'resourceCache';
		fs.mkdirSync(path.join(publicDir, 'animations'), { recursive: true });
		const imagePath = path.join(publicDir, 'animations', 'bg.png');
		fs.writeFileSync(imagePath, 'fake-image-bytes');

		await convertImage(imagePath, publicDir, storageDir);

		// this is exactly what MetaPlugin's transferProcess computes for the same
		// (filePath, publicDir, storageDir) when looking up the converted file
		const cacheKey = replaceRoot(imagePath, publicDir, storageDir, path.sep);
		expect(cacheKey).toBe(path.join('resourceCache', 'animations', 'bg.png'));

		expect(fs.existsSync(cacheKey.replace('.png', '.avif'))).toBe(true);
		expect(fs.existsSync(cacheKey.replace('.png', '.webp'))).toBe(true);
		expect(fs.existsSync(cacheKey)).toBe(true);
	});
});

describe('convertImage streams', () => {
	const imagePath = path.join('public', 'bg.png');
	const convert = () => convertImage(imagePath, 'public', '.');
	const outputs: Writable[] = [];

	beforeEach(() => {
		createReadStream.mockImplementation(() => Readable.from(['image']));
		createWriteStream.mockImplementation(() => {
			const output = new Writable({
				write(_chunk, _encoding, done) {
					setImmediate(done);
				},
				destroy(error, done) {
					setImmediate(done, error);
				},
			});
			outputs.push(output);
			return output;
		});
	});

	afterEach(() => {
		for (const output of outputs) output.destroy();
		outputs.length = 0;
		createReadStream.mockReset().mockImplementation(fs.createReadStream);
		createWriteStream.mockReset().mockImplementation(fs.createWriteStream);
	});

	it('waits for all formats to finish writing and close', async () => {
		await convert();
		const expectedFormats = ['avif', 'webp', 'png'];
		expect(outputs).toHaveLength(expectedFormats.length);
		for (const output of outputs) {
			expect(output.writableFinished).toBe(true);
			expect(output.closed).toBe(true);
		}
	});

	it('reports the source path on a read error', async () => {
		createReadStream.mockImplementationOnce(() => {
			return new Readable({
				read() {
					this.destroy(new Error('read failed'));
				},
			});
		});
		await expect(convert()).rejects.toThrow(`${imagePath} file error:\nError: read failed`);
	});

	it('reports the source path on a write error', async () => {
		createWriteStream.mockImplementationOnce(() => {
			return new Writable({
				write(_chunk, _encoding, done) {
					done(new Error('write failed'));
				},
			});
		});
		await expect(convert()).rejects.toThrow(`${imagePath} file error:\nError: write failed`);
	});

	it('reports the source path when creating a stream throws', async () => {
		createWriteStream.mockImplementationOnce(() => {
			throw new Error('open failed');
		});
		await expect(convert()).rejects.toThrow(`${imagePath} file error:\nError: open failed`);
	});
});
