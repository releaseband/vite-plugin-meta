import process from 'node:process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MetaPlugin from '../src/MetaPlugin';

const originalArgv = process.argv;
const convertProcess = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('../src/MetaPlugin', () => {
	return { default: vi.fn().mockImplementation(() => ({ convertProcess })) };
});

async function runCli(...args: string[]) {
	process.argv = ['node', 'file-convert', ...args];
	await import('../src/convert');
	return vi.mocked(MetaPlugin).mock.calls[0][0] ?? {};
}

afterEach(() => {
	process.argv = originalArgv;
	vi.clearAllMocks();
	vi.resetModules();
});

describe('file-convert', () => {
	it.each([
		{ format: 'no spaces', args: ['a,b'] },
		{ format: 'space after comma', args: ['a,', 'b'] },
		{ format: 'space before comma', args: ['a', ',b'] },
		{ format: 'spaces around comma', args: ['a', ',', 'b'] },
		{ format: 'quoted list', args: ['a, b'] },
	])('reads both lossless folders with $format', async ({ args }) => {
		const options = await runCli('--fileChangeLog', '--losslessImages', ...args);
		expect(options.losslessImages).toEqual(['a', 'b']);
	});

	it('reads lists up to the next flag and keeps scalar and boolean options', async () => {
		const options = await runCli(
			'--fileChangeLog',
			'--losslessImages', 'public/animations/background,', 'public/textures/bg',
			'--exclude', 'old bg.png', ',', 'tmp.png',
			'--audioChannels', '2',
			'--atlasVariants', 'one,two', ',three',
			'--atlasVariantScales', 'md:0.75,', 'sd:0.5',
			'--optionLog',
			'--publicDir', 'my public',
		);
		expect(options).toMatchObject({
			fileChangeLog: true,
			losslessImages: ['public/animations/background', 'public/textures/bg'],
			exclude: ['old bg.png', 'tmp.png'],
			audioOptimization: { channels: 2 },
			atlasVariants: ['one', 'two', 'three'],
			atlasVariantScales: [{ name: 'md', scale: 0.75 }, { name: 'sd', scale: 0.5 }],
			optionLog: true,
		});
		expect(convertProcess).toHaveBeenCalledWith('my public');
	});

	it('ignores empty patterns and preserves quoted lists', async () => {
		const options = await runCli('--losslessImages', 'a, , my  folder,', 'b,');
		expect(options.losslessImages).toEqual(['a', 'my  folder', 'b']);
	});

	it('does not consume flags as missing values', async () => {
		const options = await runCli('--audioChannels', '--losslessImages', '--fileChangeLog');
		expect(options.losslessImages).toBeUndefined();
		expect(options.fileChangeLog).toBe(true);
	});
});
