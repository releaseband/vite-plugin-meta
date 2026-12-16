import process from 'node:process';
import path from 'node:path';
import { resolveConfig } from 'vite';
import metaPlugin from '../src';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import MetaPlugin from '../src/MetaPlugin';
import { createProject } from './utils';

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
	vi.unstubAllEnvs();
	vi.clearAllMocks();
	vi.resetModules();
});

describe('shared JSON configuration', () => {
	it('loads the default file and merges only explicit CLI flags', async () => {
		const { root, write } = createProject();
		write('meta.config.json', JSON.stringify({
			publicDir: 'assets',
			fileChangeLog: true,
			audioOptimization: { channels: 1, mp3Quality: 5 },
			exclude: ['old.png'],
		}));
		const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
		onTestFinished(() => cwd.mockRestore());
		const options = await runCli('--audioChannels', '2', '--exclude', 'new.png');
		expect(options).toMatchObject({
			fileChangeLog: true,
			audioOptimization: { channels: 2, mp3Quality: 5 },
			exclude: ['new.png'],
		});
		expect(convertProcess).toHaveBeenCalledWith('assets');
	});

	it('keeps --config as the hash file name without reading it as settings', async () => {
		const options = await runCli('--config', 'custom-hash.json');
		expect(options.hashConfigName).toBe('custom-hash.json');
	});

	it('selects a different CLI config independently of the hash file', async () => {
		const { root, write } = createProject();
		write('meta.config.json', 'invalid');
		write('custom.json', '{"storageDir":"custom-cache","hashConfigName":"default-hash.json"}');
		const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
		onTestFinished(() => cwd.mockRestore());
		const options = await runCli('--configFile', 'custom.json', '--config', 'hash.json');
		expect(options).toMatchObject({ storageDir: 'custom-cache', hashConfigName: 'hash.json' });
	});

	it.each([undefined, 'custom.json'])('resolves %s from Vite root and honors inline options', async (configFile) => {
		vi.stubEnv('GAME_VERSION', undefined);
		const { root, write } = createProject();
		write(configFile ?? 'meta.config.json', '{"version":"1.0.0","optionLog":true,"audioOptimization":{"channels":1}}');
		const plugin = metaPlugin({ configFile, optionLog: false, audioOptimization: { mp3Quality: 5 } });
		await resolveConfig({ root, configFile: false, plugins: [plugin] }, 'build');
		expect(MetaPlugin).toHaveBeenCalledWith(expect.objectContaining({
			version: '1.0.0',
			optionLog: false,
			audioOptimization: { channels: 1, mp3Quality: 5 },
		}));
	});

	it.each([
		{ env: '3.0.0', inline: undefined, expected: '3.0.0' },
		{ env: '3.0.0', inline: '2.0.0', expected: '3.0.0' },
		{ env: undefined, inline: '2.0.0', expected: '2.0.0' },
		{ env: '', inline: '2.0.0', expected: '' },
	])('uses $expected with GAME_VERSION=$env and inline version=$inline', async ({ env, inline, expected }) => {
		vi.stubEnv('GAME_VERSION', env);
		const { root, write } = createProject();
		write('meta.config.json', '{"version":"1.0.0"}');
		const plugin = metaPlugin({ version: inline });
		await resolveConfig({ root, configFile: false, plugins: [plugin] }, 'build');
		expect(MetaPlugin).toHaveBeenCalledWith(expect.objectContaining({ version: expected }));
	});

	it('rejects --configFile without a path', async () => {
		await expect(runCli('--configFile', '--optionLog')).rejects.toThrow('--configFile requires a file path');
	});

	it('stops Vite before plugin initialization if the default config is invalid', async () => {
		const { root, write } = createProject();
		write('meta.config.json', '{"convert":"false"}');
		const result = resolveConfig({ root, configFile: false, plugins: [metaPlugin()] }, 'build');
		await expect(result).rejects.toThrow('convert: Expected boolean, received string');
		expect(MetaPlugin).not.toHaveBeenCalled();
	});

	it('reports unknown keys and nested validation errors together', async () => {
		const { root, write } = createProject();
		write('bad.json', JSON.stringify({
			convertLogs: true,
			audioOptimization: { channels: 'two', bitrate: 128 },
			atlasVariantScales: [{ name: 'sd', scale: 1 }],
		}));
		const result = runCli('--configFile', path.join(root, 'bad.json'));
		for (const field of ['convertLogs', 'audioOptimization.channels', 'bitrate', 'atlasVariantScales.0.scale']) {
			await expect(result).rejects.toThrow(field);
		}
		expect(convertProcess).not.toHaveBeenCalled();
	});

	it.each([undefined, '{', 'null', '[]', '{"audioOptimization":{"channels":"two"}}', '{"convert":"false"}'])(
		'rejects missing or invalid explicit config %s before conversion',
		async (contents) => {
			const { root, write } = createProject();
			if (contents !== undefined) write('bad.json', contents);
			await expect(runCli('--configFile', path.join(root, 'bad.json'))).rejects.toThrow('bad.json');
			expect(convertProcess).not.toHaveBeenCalled();
		}
	);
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
