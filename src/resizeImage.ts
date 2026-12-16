import { dirname, extname } from 'node:path';
import sharp from 'sharp';

import type { AtlasRegion } from './atlasVariants';
import { encodePng } from './png';
import { checkDir } from './processes';
import { AVIF_QUALITY, DEFAULT_PNG_RGB_BITS, Ext, FULL_PNG_RGB_BITS, type PngRgbBits } from './types';

type RawImage = {
	readonly data: Buffer;
	readonly width: number;
	readonly height: number;
};

const RGBA_CHANNELS = 4;
const RESIZE_OPTIONS: sharp.ResizeOptions = { fit: 'fill', kernel: 'lanczos3' };

function fromRaw({ data, width, height }: RawImage): sharp.Sharp {
	return sharp(data, { raw: { width, height, channels: RGBA_CHANNELS } });
}

async function resizeRaw(image: RawImage, width: number, height: number, pma: boolean): Promise<RawImage> {
	if (!pma) {
		const data = await fromRaw(image).resize(width, height, RESIZE_OPTIONS).raw().toBuffer();
		return { data, width, height };
	}
	const [rgb, alpha] = await Promise.all([
		fromRaw(image).removeAlpha().resize(width, height, RESIZE_OPTIONS).raw().toBuffer(),
		fromRaw(image).extractChannel(3).resize(width, height, RESIZE_OPTIONS).raw().toBuffer(),
	]);
	const data = Buffer.alloc(width * height * 4);
	for (let pixel = 0; pixel < width * height; pixel += 1) {
		const a = alpha[pixel] ?? 0;
		data[pixel * 4] = Math.min(rgb[pixel * 3] ?? 0, a);
		data[pixel * 4 + 1] = Math.min(rgb[pixel * 3 + 1] ?? 0, a);
		data[pixel * 4 + 2] = Math.min(rgb[pixel * 3 + 2] ?? 0, a);
		data[pixel * 4 + 3] = a;
	}
	return { data, width, height };
}

async function cropRaw(image: RawImage, { x, y, width, height }: AtlasRegion['from']): Promise<RawImage | null> {
	const left = Math.max(0, x);
	const top = Math.max(0, y);
	const right = Math.min(image.width, x + width);
	const bottom = Math.min(image.height, y + height);
	if (right <= left || bottom <= top) return null;
	const extract = { left, top, width: right - left, height: bottom - top };
	const data = await fromRaw(image).extract(extract).raw().toBuffer();
	return { data, width: extract.width, height: extract.height };
}

function paste(page: RawImage, region: RawImage, left: number, top: number): void {
	const width = Math.min(region.width, page.width - left);
	if (width <= 0) return;
	for (let row = 0; row < region.height && top + row < page.height; row += 1) {
		const from = row * region.width * 4;
		region.data.copy(page.data, ((top + row) * page.width + left) * 4, from, from + width * 4);
	}
}

async function resizeRegions(page: RawImage, source: RawImage, regions: ReadonlyArray<AtlasRegion>, pma: boolean) {
	const resized = await Promise.all(
		regions.map(async ({ from, to }) => {
			const crop = await cropRaw(source, from);
			return crop ? { to, image: await resizeRaw(crop, to.width, to.height, pma) } : null;
		})
	);
	resized.forEach((item) => {
		if (item) paste(page, item.image, item.to.x, item.to.y);
	});
}

type ResizeOptions = {
	pma?: boolean;
	regions?: ReadonlyArray<AtlasRegion>;
	pngRgbBits?: PngRgbBits;
};

export async function resizeImage(
	imagePath: string,
	outputPath: string,
	width: number,
	height: number,
	formats: ReadonlyArray<Ext>,
	{ pma = false, regions = [], pngRgbBits = DEFAULT_PNG_RGB_BITS }: ResizeOptions = {}
): Promise<void> {
	checkDir(dirname(outputPath));
	const ext = extname(outputPath);
	try {
		const { data, info } = await sharp(imagePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		const source: RawImage = { data, width: info.width, height: info.height };
		const page = await resizeRaw(source, width, height, pma);
		await resizeRegions(page, source, regions, pma);
		const resized = fromRaw(page);
		const encoders: Record<string, () => sharp.Sharp> = {
			[Ext.avif]: () => resized.clone().avif({ lossless: false, quality: AVIF_QUALITY }),
			[Ext.webp]: () => resized.clone().webp({ lossless: false }),
			[Ext.png]: () => {
				const pixels = pngRgbBits === FULL_PNG_RGB_BITS ? page.data : Buffer.from(page.data);
				return encodePng(pixels, { width, height, channels: RGBA_CHANNELS }, pngRgbBits, pma);
			},
			[Ext.jpg]: () => resized.clone().flatten().jpeg({ quality: 90 }),
			[Ext.jpeg]: () => resized.clone().flatten().jpeg({ quality: 90 }),
		};
		await Promise.all(
			formats.map((format) => {
				const encode = encoders[format];
				if (!encode) throw new Error(`unsupported image format ${format}`);
				return encode().toFile(outputPath.replace(ext, format));
			})
		);
		sharp.cache(false);
	} catch (err) {
		throw new Error(`${resizeImage.name} ${imagePath} file error:\n${String(err)}`);
	}
}

export function pageFormats(formats: ReadonlyArray<Ext>, pageExt: string): ReadonlyArray<Ext> {
	const ext = pageExt.toLowerCase();
	if (ext !== Ext.jpg && ext !== Ext.jpeg) return formats;
	return [...formats.filter((format) => format !== Ext.png), ext === Ext.jpg ? Ext.jpg : Ext.jpeg];
}

export async function getImageSize(imagePath: string): Promise<{ width: number; height: number }> {
	const { width = 0, height = 0 } = await sharp(imagePath).metadata();
	return { width, height };
}
