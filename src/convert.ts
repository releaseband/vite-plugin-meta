#!/usr/bin/env node
import process from 'node:process';
import MetaPlugin from './MetaPlugin';
import { resolveOptions } from './config';
import { atlasVariantScaleSchema, Names } from './types';

const enum Flags {
	storageDir = '--storageDir',
	publicDir = '--publicDir',
	hashConfigName = '--config',
	configFile = '--configFile',
	selectFilesLog = '--selectFilesLog',
	filesHashLog = '--filesHashLog',
	convertLog = '--convertLog',
	optionLog = '--optionLog',
	publicLog = '--publicLog',
	fileChangeLog = '--fileChangeLog',
	exclude = '--exclude',
	losslessImages = '--losslessImages',
	audioSampleRate = '--audioSampleRate',
	audioChannels = '--audioChannels',
	mp3Quality = '--mp3Quality',
	oggQuality = '--oggQuality',
	m4aBitrate = '--m4aBitrate',
	m4aVbrQuality = '--m4aVbrQuality',
	atlasVariants = '--atlasVariants',
	atlasVariantScales = '--atlasVariantScales',
}

export const getParameter = (key: string) => {
	const index = process.argv.indexOf(key);
	if (index === -1) return null;
	const value = process.argv[index + 1];
	return value === undefined || value.startsWith('--') ? null : value;
};

export const checkParameter = (key: string) => process.argv.includes(key);

const getListParameter = (key: string) => {
	const index = process.argv.indexOf(key);
	if (index === -1) return undefined;

	const next = process.argv.findIndex((arg, i) => i > index && arg.startsWith('--'));

	const items = process.argv
		.slice(index + 1, next === -1 ? undefined : next)
		.join(' ')
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
	return items.length ? items : undefined;
};

export const getNumberParameter = (key: string): number | undefined => {
	const value = getParameter(key);
	if (!value) return undefined;
	const numberValue = Number(value);
	if (Number.isNaN(numberValue)) throw new Error(`${key} must be a number`);
	return numberValue;
};

const configFile = getParameter(Flags.configFile);
if (checkParameter(Flags.configFile) && !configFile) throw new Error('--configFile requires a file path');

const { publicDir = Names.publicDir, ...options } = resolveOptions(process.cwd(), configFile ?? undefined, {
	publicDir: getParameter(Flags.publicDir) ?? undefined,
	storageDir: getParameter(Flags.storageDir) ?? undefined,
	hashConfigName: getParameter(Flags.hashConfigName) ?? undefined,
	selectFilesLog: checkParameter(Flags.selectFilesLog) || undefined,
	filesHashLog: checkParameter(Flags.filesHashLog) || undefined,
	convertLog: checkParameter(Flags.convertLog) || undefined,
	optionLog: checkParameter(Flags.optionLog) || undefined,
	publicLog: checkParameter(Flags.publicLog) || undefined,
	fileChangeLog: checkParameter(Flags.fileChangeLog) || undefined,
	losslessImages: getListParameter(Flags.losslessImages),
	audioOptimization: {
		sampleRate: getNumberParameter(Flags.audioSampleRate),
		channels: getNumberParameter(Flags.audioChannels),
		mp3Quality: getNumberParameter(Flags.mp3Quality),
		oggQuality: getNumberParameter(Flags.oggQuality),
		m4aBitrate: getParameter(Flags.m4aBitrate) ?? undefined,
		m4aVbrQuality: getNumberParameter(Flags.m4aVbrQuality),
	},
	atlasVariants: getListParameter(Flags.atlasVariants),
	atlasVariantScales: getListParameter(Flags.atlasVariantScales)?.map((item) => {
		const [name = '', scale = ''] = item.split(':');
		const result = atlasVariantScaleSchema.safeParse({ name, scale: Number(scale) });
		if (!result.success) {
			throw new Error(`${Flags.atlasVariantScales} expects name:scale, e.g. md:0.75,sd:0.5`);
		}
		return result.data;
	}),
	exclude: getListParameter(Flags.exclude),
});

const plugin = new MetaPlugin(options);
plugin.convertProcess(publicDir).catch((err) => {
	console.error(String(err));
	process.exit(1);
});
