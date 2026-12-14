#!/usr/bin/env node
import process from 'node:process';
import MetaPlugin from './MetaPlugin';
import { Names } from './types';

const enum Flags {
	storageDir = '--storageDir',
	publicDir = '--publicDir',
	configName = '--config',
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

function getListParameter(key: string) {
	const index = process.argv.indexOf(key);
	if (index === -1) return undefined;

	const parts = [];
	for (let i = index + 1; i < process.argv.length; i++) {
		const part = process.argv[i];
		if (part.startsWith('--')) break;
		parts.push(part);
	}

	const items = parts
		.join(' ')
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
	return items.length ? items : undefined;
}

export const getNumberParameter = (key: string): number | undefined => {
	const value = getParameter(key);
	if (!value) return undefined;
	const numberValue = Number(value);
	if (Number.isNaN(numberValue)) throw new Error(`${key} must be a number`);
	return numberValue;
};

const plugin = new MetaPlugin({
	storageDir: getParameter(Flags.storageDir) ?? Names.storageDir,
	hashConfigName: getParameter(Flags.configName) ?? Names.hashConfigName,
	selectFilesLog: checkParameter(Flags.selectFilesLog),
	filesHashLog: checkParameter(Flags.filesHashLog),
	convertLog: checkParameter(Flags.convertLog),
	optionLog: checkParameter(Flags.optionLog),
	publicLog: checkParameter(Flags.publicLog),
	fileChangeLog: checkParameter(Flags.fileChangeLog),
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
		const numberScale = Number(scale);
		if (!name || Number.isNaN(numberScale) || numberScale <= 0 || numberScale >= 1) {
			throw new Error(`${Flags.atlasVariantScales} expects name:scale, e.g. md:0.75,sd:0.5`);
		}
		return { name, scale: numberScale };
	}),
	exclude: getListParameter(Flags.exclude),
});

const publicDir = getParameter(Flags.publicDir) ?? Names.publicDir;
plugin.convertProcess(publicDir).catch((err) => {
	console.error(String(err));
	process.exit(1);
});
