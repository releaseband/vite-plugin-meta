import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { Logger, PluginOption } from 'vite';

import { isVariantRequest, variantContentType } from './devVariants';
import { watchVariants } from './devWatcher';
import MetaPlugin from './MetaPlugin';
import { buildError, errorStack, greenText, redText } from './utils';
import { resolveOptions } from './config';
import type { MetaPluginConfig } from './types';

export type PluginConfig = {
	readonly command: 'build' | 'serve';
	readonly logger: Logger;
	readonly publicDir: string;
	readonly outDir: string;
	readonly base: string;
};

function createError(err: unknown): string {
	process.exitCode = 1;
	const error = buildError(err);
	return `\n${redText(error.message)}${errorStack(error)}`;
}

const metaPlugin = (pluginConfig: MetaPluginConfig = {}): PluginOption => {
	let plugin: MetaPlugin;
	let convert: boolean;
	let audioDuration: boolean;
	let config: PluginConfig;
	let folders: readonly string[] = [];
	let watcher: ReturnType<typeof watchVariants> | undefined;
	let startWatching: (() => void) | undefined;

	return {
		name: 'vite-plugin-meta',
		configResolved(viteConfig) {
			const { configFile, ...overrides } = pluginConfig;
			const options = resolveOptions(viteConfig.root, configFile, overrides);
			folders = options.atlasVariants ?? [];
			const version = process.env['GAME_VERSION'] ?? options.version;
			convert = options.convert ?? true;
			audioDuration = options.audioDuration ?? true;
			plugin = new MetaPlugin({ ...options, version });
			const sep = viteConfig.publicDir.includes(path.win32.sep) ? path.win32.sep : path.posix.sep;
			config = {
				command: viteConfig.command,
				logger: viteConfig.logger,
				outDir: viteConfig.build.outDir,
				publicDir: viteConfig.publicDir.split(sep).at(-1) ?? '',
				base: viteConfig.base,
			};
		},
		async buildStart() {
			if (config.command === 'build') return;
			try {
				plugin.selectFiles(config.publicDir);
				if (audioDuration) await plugin.audioDurationProcess();
				await plugin.writeConfig(false, config.publicDir);
				await plugin.devVariantsProcess(config.publicDir);
				const problems = plugin.devVariantProblems(config.publicDir);
				if (problems.length) config.logger.warn(`atlas variants check:\n${problems.join('\n')}`);
			} catch (err) {
				config.logger.error(createError(err));
			} finally {
				startWatching?.();
			}
		},

		configureServer(server) {
			startWatching = () => {
				if (!folders.length || watcher) return;
				watcher = watchVariants(server, config.publicDir, folders, () => {
					return plugin.devVariantsProcess(config.publicDir);
				});
			};
			server.middlewares.use(async (req, res, next) => {
				try {
					const pathname = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
					if (!isVariantRequest(pathname)) return next();
					await watcher?.ready();
					const base = config.base.startsWith('/') ? config.base : '/';
					const relativePath = pathname.startsWith(base) ? pathname.slice(base.length) : pathname.slice(1);
					const filePath = plugin.resolveVariantPath(relativePath);
					if (!filePath || !existsSync(filePath)) return next();
					res.setHeader('Content-Type', variantContentType(filePath));
					res.setHeader('Content-Length', statSync(filePath).size);
					createReadStream(filePath).on('error', next).pipe(res);
				} catch (error) {
					next(error);
				}
			});
		},

		async buildEnd() {
			if (config.command === 'build') return;
			try {
				await watcher?.close();
				watcher = undefined;
				await plugin.removeConfig();
			} catch (err) {
				config.logger.error(createError(err));
			}
		},
		async closeBundle() {
			if (config.command !== 'build') return;
			const { logger, outDir } = config;
			logger.info(`\n${greenText('Metaprocesses started')}`);
			try {
				if (convert) await plugin.convertProcess(config.publicDir);
				plugin.selectFiles(outDir);
				if (audioDuration) await plugin.audioDurationProcess();
				await plugin.writeConfig(convert, outDir);
				if (convert) await plugin.transferProcess();
				logger.info(`${greenText('✓')} metaprocesses completed\n`);
			} catch (err) {
				logger.error(createError(err));
			}
			if (convert) plugin.checkVariants(outDir);
		},
	};
};

export default metaPlugin;
