import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import { type AtlasVariant, variantFileName } from './atlasVariants';
import { makeImageHash } from './imageHash';
import { getImageSize, pageFormats, resizeImage } from './resizeImage';
import { Ext, type PngRgbBits } from './types';

export const IMAGE_EXTENSIONS: ReadonlyArray<string> = [Ext.png, Ext.jpg, Ext.jpeg];

export type ImageVariantsParams = {
	readonly imagePath: string;
	readonly outputDir: string;
	readonly scales: ReadonlyArray<AtlasVariant>;
	readonly formats: ReadonlyArray<Ext>;
	readonly pngRgbBits?: PngRgbBits;
	readonly filesHash: Record<string, string>;
	readonly hashKey: string;
};

export async function processImageVariants(params: ImageVariantsParams): Promise<Array<string>> {
	const { imagePath, outputDir, scales, formats, pngRgbBits, filesHash, hashKey } = params;
	const imageName = path.basename(imagePath);
	const ext = path.extname(imageName);
	const pending = scales.filter(
		(variant) => !existsSync(path.join(path.dirname(imagePath), variantFileName(imageName, variant.name)))
	);
	const targets = pending.map((variant) => ({
		variant,
		target: path.join(outputDir, variantFileName(imageName, variant.name)),
	}));
	const expected = targets.flatMap(({ target }) =>
		pageFormats(formats, ext).map((format) => target.replace(new RegExp(`${ext}$`), format))
	);

	const fileHash = await makeImageHash(imagePath, { scales, formats, pngRgbBits });
	if (filesHash[hashKey] === fileHash && expected.every((file) => existsSync(file))) return expected;

	const { width, height } = await getImageSize(imagePath);
	await mkdir(outputDir, { recursive: true });
	await Promise.all(
		targets.map(({ variant, target }) =>
			resizeImage(
				imagePath,
				target,
				Math.max(1, Math.round(width * variant.scale)),
				Math.max(1, Math.round(height * variant.scale)),
				pageFormats(formats, ext),
				{ pngRgbBits }
			)
		)
	);
	filesHash[hashKey] = fileHash;
	return expected;
}
