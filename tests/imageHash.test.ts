import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';

import { defaultAtlasVariants } from '../src/atlasVariants';
import { makeImageHash } from '../src/imageHash';
import { Ext } from '../src/types';

it('reuses the image hash until the input or compression mode changes', async ({ onTestFinished }) => {
	const dir = await mkdtemp(path.join(tmpdir(), 'image-hash-'));
	onTestFinished(() => rm(dir, { recursive: true, force: true }));
	const source = path.join(dir, 'image.png');
	await writeFile(source, 'original');
	const hash = await makeImageHash(source, { isLossLess: false });
	expect(await makeImageHash(source, { isLossLess: false })).toBe(hash);
	expect(await makeImageHash(source, { isLossLess: true })).not.toBe(hash);
	await writeFile(source, 'edited');
	expect(await makeImageHash(source, { isLossLess: false })).not.toBe(hash);
});

it('tracks variant scales, formats and atlas page contents', async ({ onTestFinished }) => {
	const dir = await mkdtemp(path.join(tmpdir(), 'atlas-hash-'));
	onTestFinished(() => rm(dir, { recursive: true, force: true }));
	const atlas = path.join(dir, 'sprites.atlas');
	const page = path.join(dir, 'page.png');
	await writeFile(atlas, 'page.png');
	await writeFile(page, 'original');
	const options = { scales: defaultAtlasVariants, formats: [Ext.png], pages: [page] };
	const hash = await makeImageHash(atlas, options);
	expect(await makeImageHash(atlas, options)).toBe(hash);
	expect(await makeImageHash(atlas, { ...options, scales: [] })).not.toBe(hash);
	expect(await makeImageHash(atlas, { ...options, formats: [Ext.webp] })).not.toBe(hash);
	await writeFile(page, 'edited');
	expect(await makeImageHash(atlas, options)).not.toBe(hash);
});
