import { createHash } from 'node:crypto';
import sharp from 'sharp';

import { ATLAS_VARIANTS_CACHE_VERSION, type AtlasVariant } from './atlasVariants';
import { effectivePngBits, pngCacheKey } from './png';
import { makeHash } from './processes';
import { AVIF_QUALITY, type Ext, type ImageOptions, type PngRgbBits } from './types';

type VariantHashOptions = {
	scales: ReadonlyArray<AtlasVariant>;
	formats: ReadonlyArray<Ext>;
	pages?: ReadonlyArray<string>;
	pngRgbBits?: PngRgbBits;
};

export async function makeImageHash(source: string, options: ImageOptions | VariantHashOptions) {
	const variants = 'scales' in options ? options : undefined;
	const sources = [source, ...(variants?.pages ?? [])];
	const hashes = await Promise.all(sources.map(makeHash));
	const isLossLess = 'isLossLess' in options && options.isLossLess;
	const bits = effectivePngBits({ isLossLess, pngRgbBits: options.pngRgbBits });
	const imageToolVersion = JSON.stringify([sharp.versions, pngCacheKey(bits)]);
	const settings = {
		quality: isLossLess ? 'lossless' : AVIF_QUALITY,
		variantVersion: variants && ATLAS_VARIANTS_CACHE_VERSION,
		scales: variants?.scales,
		formats: variants?.formats,
	};
	return createHash('md5').update(imageToolVersion).update(JSON.stringify([hashes, settings])).digest('hex');
}
