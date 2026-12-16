import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { configSchema, type FileOptions, nonBlankStringSchema, type OverrideOptions } from './types';

function readOptions(root: string, configFile?: string): FileOptions {
	if (configFile !== undefined && !nonBlankStringSchema.safeParse(configFile).success) {
		throw new Error('configFile requires a file path');
	}
	const file = path.resolve(root, configFile ?? 'meta.config.json');
	try {
		const options = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
		return configSchema.parse(options);
	} catch (error) {
		if (configFile === undefined && error instanceof Error && 'code' in error && error.code === 'ENOENT') return {};
		let message = String(error);
		if (error instanceof z.ZodError) {
			message = error.issues.map((issue) => {
				return issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message;
			}).join('\n');
		}
		throw new Error(`Cannot load meta config "${file}": ${message}`, { cause: error });
	}
}

const defined = <T extends object>(options: T) => {
	const result = { ...options };
	for (const key in result) {
		if (result[key] === undefined) delete result[key];
	}
	return result;
};

export function resolveOptions(root: string, configFile: string | undefined, overrides: OverrideOptions) {
	const options = readOptions(root, configFile);
	return {
		...options,
		...defined(overrides),
		pngRgbBits: options.pngRgbBits,
		audioOptimization: { ...options.audioOptimization, ...defined(overrides.audioOptimization ?? {}) },
	};
}
