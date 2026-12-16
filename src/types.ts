import { z } from 'zod';

export const MAX_ANIMATION_SIZE = 10_000_000;
export const AVIF_QUALITY = 85;
export const DEFAULT_PNG_RGB_BITS = 5;
export const FULL_PNG_RGB_BITS = 8;
const pngRgbBitsSchema = z.union([
	z.literal(DEFAULT_PNG_RGB_BITS),
	z.literal(6),
	z.literal(7),
	z.literal(FULL_PNG_RGB_BITS),
]);
export type PngRgbBits = z.infer<typeof pngRgbBitsSchema>;
export type ImageOptions = { isLossLess: boolean; pngRgbBits?: PngRgbBits };

export const enum Names {
	metaConfigName = 'meta.json',
	hashConfigName = 'files-hash.json',
	publicDir = 'public',
	storageDir = 'resourceCache',
	variantsDir = 'variants',
}

export const enum Ext {
	avif = '.avif',
	webp = '.webp',
	png = '.png',
	gif = '.gif',
	mp3 = '.mp3',
	ogg = '.ogg',
	m4a = '.m4a',
	jpg = '.jpg',
	jpeg = '.jpeg',
	wav = '.wav',
	atlas = '.atlas',
	mp4 = '.mp4',
	av1 = '.av1',
}

export const enum VideoCodecs {
	h264 = 'h264',
	av1 = 'av1',
}

export type FileFormats = ReadonlyArray<string>;

export type TrackDuration = Readonly<Record<string, number>>;

export type TexturesConfig = {
	readonly formats: FileFormats;
};

export type SoundsConfig = {
	readonly formats: FileFormats;
	readonly trackDuration: TrackDuration;
};

export type VideoConfig = {
	readonly codecs: ReadonlyArray<string>;
};

export const defaultAudioOptimization = {
	sampleRate: 44100,
	channels: 2,
	mp3Quality: 6,
	oggQuality: 2,
	m4aBitrate: '96k',
	m4aVbrQuality: undefined as number | undefined,
} as const;

type WidenDefaultOption<T> = T extends number ? number : T extends string ? string : T;

export type RequiredAudioOptimizationOptions = {
	readonly [Key in keyof typeof defaultAudioOptimization]: WidenDefaultOption<(typeof defaultAudioOptimization)[Key]>;
};

export type MetaConfig = {
	readonly prod: boolean;
	readonly gameVersion: string;
	readonly textures: TexturesConfig;
	readonly sounds: SoundsConfig;
	readonly video: VideoConfig;
};

export const nonBlankStringSchema = z.string().regex(/\S/, 'Expected a non-empty string');
const stringList = z.array(nonBlankStringSchema).readonly();
const finiteNumber = z.number().finite();

export const atlasVariantScaleSchema = z.strictObject({
	name: nonBlankStringSchema,
	scale: z.number().gt(0).lt(1),
});

const audioOptimizationSchema = z.strictObject({
	sampleRate: finiteNumber,
	channels: finiteNumber,
	mp3Quality: finiteNumber,
	oggQuality: finiteNumber,
	m4aBitrate: z.string().regex(/^\d+(?:\.\d+)?[kKmM]?$/),
	m4aVbrQuality: finiteNumber,
}).partial();

const sharedOptionsSchema = z.strictObject({
	version: nonBlankStringSchema,
	metaConfigName: nonBlankStringSchema,
	hashConfigName: nonBlankStringSchema,
	storageDir: nonBlankStringSchema,
	publicDir: nonBlankStringSchema,
	selectFilesLog: z.boolean(),
	filesHashLog: z.boolean(),
	convertLog: z.boolean(),
	optionLog: z.boolean(),
	publicLog: z.boolean(),
	fileChangeLog: z.boolean(),
	convert: z.boolean(),
	audioDuration: z.boolean(),
	losslessImages: stringList,
	atlasVariants: stringList,
	exclude: stringList,
	atlasVariantScales: z.array(atlasVariantScaleSchema).readonly(),
	audioOptimization: audioOptimizationSchema,
}).partial();

export const configSchema = sharedOptionsSchema.extend({
	pngRgbBits: pngRgbBitsSchema.optional(),
});

export type OverrideOptions = z.infer<typeof sharedOptionsSchema>;
export type FileOptions = z.infer<typeof configSchema>;
export type AudioOptimizationOptions = z.infer<typeof audioOptimizationSchema>;

export type MetaPluginConfig = Omit<OverrideOptions, 'publicDir'> & {
	readonly configFile?: string;
};

type ConversionOptions = Omit<FileOptions, 'publicDir' | 'convert' | 'audioDuration'>;
type DefaultedOptions = 'version' | 'metaConfigName' | 'hashConfigName' | 'storageDir' | 'exclude';

export type MetaPluginOption = Readonly<ConversionOptions & Required<Pick<ConversionOptions, DefaultedOptions>>>;
