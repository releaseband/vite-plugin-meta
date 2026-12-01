import { dirname, extname } from 'node:path';
import sharp from 'sharp';

import { checkDir } from './processes';
import { Ext } from './types';

async function resizeChannels(
	imagePath: string,
	width: number,
	height: number,
	channels: 'rgb' | 'alpha'
): Promise<Buffer> {
	const source = sharp(imagePath).ensureAlpha();
	const selected = channels === 'rgb' ? source.removeAlpha() : source.extractChannel(3);
	return selected.resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
}

export async function resizeImage(
	imagePath: string,
	outputPath: string,
	width: number,
	height: number,
	formats: ReadonlyArray<Ext>,
	pma = false,
	isLossLess = false
): Promise<void> {
	checkDir(dirname(outputPath));
	const ext = extname(outputPath);
	try {
		let resized: sharp.Sharp;
		if (pma) {
			const [rgb, alpha] = await Promise.all([
				resizeChannels(imagePath, width, height, 'rgb'),
				resizeChannels(imagePath, width, height, 'alpha'),
			]);
			const rgba = Buffer.alloc(width * height * 4);
			for (let pixel = 0; pixel < width * height; pixel += 1) {
				const a = alpha[pixel] ?? 0;
				rgba[pixel * 4] = Math.min(rgb[pixel * 3] ?? 0, a);
				rgba[pixel * 4 + 1] = Math.min(rgb[pixel * 3 + 1] ?? 0, a);
				rgba[pixel * 4 + 2] = Math.min(rgb[pixel * 3 + 2] ?? 0, a);
				rgba[pixel * 4 + 3] = a;
			}
			resized = sharp(rgba, { raw: { width, height, channels: 4 } });
		} else {
			resized = sharp(imagePath).resize(width, height, {
				fit: 'fill',
				kernel: 'lanczos3',
			});
		}
		const encoders: Record<string, () => sharp.Sharp> = {
			[Ext.avif]: () => resized.clone().avif({ lossless: isLossLess }),
			[Ext.webp]: () => resized.clone().webp({ lossless: isLossLess }),
			[Ext.png]: () => resized.clone().png({ palette: true, compressionLevel: isLossLess ? 0 : 9 }),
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

export const imageToolVersion = JSON.stringify(sharp.versions);

export function pageFormats(formats: ReadonlyArray<Ext>, pageExt: string): ReadonlyArray<Ext> {
	const ext = pageExt.toLowerCase();
	if (ext !== Ext.jpg && ext !== Ext.jpeg) return formats;
	return [...formats.filter((format) => format !== Ext.png), ext === Ext.jpg ? Ext.jpg : Ext.jpeg];
}
