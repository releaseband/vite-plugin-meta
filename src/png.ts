import sharp from 'sharp';

import { DEFAULT_PNG_RGB_BITS, FULL_PNG_RGB_BITS, type ImageOptions, type PngRgbBits } from './types';

const BYTE_MAX = 2 ** FULL_PNG_RGB_BITS - 1;
const RGB_CHANNELS = 3;
const MAX_PNG_COMPRESSION = 9;
export const pngCacheKey = (bits: PngRgbBits) => `rgb${bits}-adaptive`;
export const effectivePngBits = ({ isLossLess, pngRgbBits = DEFAULT_PNG_RGB_BITS }: ImageOptions) => {
	return isLossLess ? FULL_PNG_RGB_BITS : pngRgbBits;
};
const options = { palette: false, compressionLevel: MAX_PNG_COMPRESSION, adaptiveFiltering: true };

const createLevels = (bits: PngRgbBits) => {
	const maxLevel = 2 ** bits - 1;
	return Uint8Array.from({ length: BYTE_MAX + 1 }, (_, value) => {
		const level = Math.round(value * maxLevel / BYTE_MAX);
		return Math.round(level * BYTE_MAX / maxLevel);
	});
};

// The caller must pass a private pixel buffer, since RGB is quantized in place.
export function encodePng(pixels: Buffer, raw: sharp.Raw, bits: PngRgbBits, pma = false) {
	if (bits === FULL_PNG_RGB_BITS) return sharp(pixels, { raw }).png(options);
	const levels = createLevels(bits);
	for (let offset = 0; offset < pixels.length; offset += raw.channels) {
		// Premultiplied colours must stay within alpha even when rounded up.
		const limit = pma ? pixels[offset + RGB_CHANNELS] : BYTE_MAX;
		for (let channel = 0; channel < RGB_CHANNELS; channel++) {
			const index = offset + channel;
			pixels[index] = Math.min(levels[pixels[index]], limit);
		}
	}
	return sharp(pixels, { raw }).png(options);
}

export async function convertPng(image: sharp.Sharp, imageOptions: ImageOptions) {
	const bits = effectivePngBits(imageOptions);
	if (bits === FULL_PNG_RGB_BITS) return image.png(options);
	const { data, info } = await image.toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
	const { width, height, channels } = info;
	return encodePng(data, { width, height, channels }, bits);
}
