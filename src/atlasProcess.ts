import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
	type AtlasVariant,
	getAtlasPageNames,
	ORIGINAL_VARIANT,
	scaleAtlas,
	variantFileName,
} from './atlasVariants';
import { replaceRoot } from './helpers';
import { makeImageHash } from './imageHash';
import { pageFormats, resizeImage } from './resizeImage';
import { getSpritesheetPageNames, parseSpritesheet, scaleSpritesheet } from './spritesheetVariants';
import { Ext, MetaPluginOption } from './types';
import { fileLog } from './utils';
import { variantImageFormats } from './variantsCheck';

const isSpritesheetFile = (file: string) => path.extname(file).toLowerCase() === '.json';

export const isTextureAtlas = (file: string) =>
	path.extname(file).toLowerCase() === Ext.atlas ||
	(isSpritesheetFile(file) && parseSpritesheet(readFileSync(file, 'utf-8')) !== null);

const scaleTextureAtlas = (file: string, text: string, scale: number, variant: string) =>
	isSpritesheetFile(file) ? scaleSpritesheet(text, scale, variant) : scaleAtlas(text, scale, variant);

export const getPageNames = (file: string, text: string) =>
	isSpritesheetFile(file) ? getSpritesheetPageNames(text) : getAtlasPageNames(text);

export type AtlasVariantsParams = {
	readonly publicDir: string;
	readonly root: string;
	readonly scales: ReadonlyArray<AtlasVariant>;
	readonly option: MetaPluginOption;
	readonly hashPrefix: string;
};

export async function processAtlasVariants(
	atlasPath: string,
	filesHash: Record<string, string>,
	params: AtlasVariantsParams
): Promise<Array<string>> {
	try {
		const formats = variantImageFormats;
		const atlasText = await readFile(atlasPath, { encoding: 'utf-8' });
		const atlasDir = path.dirname(atlasPath);
		const outputDir = path.dirname(replaceRoot(atlasPath, params.publicDir, params.root, path.sep));
		const atlasName = path.basename(atlasPath);
		const hasArtistVariant = (variant: string) => existsSync(path.join(atlasDir, variantFileName(atlasName, variant)));
		const originalPath = hasArtistVariant(ORIGINAL_VARIANT)
			? null
			: path.join(outputDir, variantFileName(atlasName, ORIGINAL_VARIANT));
		const scaled = params.scales
			.filter((variant) => !hasArtistVariant(variant.name))
			.map((variant) => ({ variant, atlas: scaleTextureAtlas(atlasPath, atlasText, variant.scale, variant.name) }));

		const expected = originalPath ? [originalPath] : [];
		scaled.forEach(({ variant, atlas }) => {
			expected.push(path.join(outputDir, variantFileName(atlasName, variant.name)));
			atlas.pages.forEach((page) => {
				const ext = path.extname(page.target);
				pageFormats(formats, ext).forEach((format) =>
					expected.push(path.join(outputDir, page.target.replace(ext, format)))
				);
			});
		});

		const pages = getPageNames(atlasPath, atlasText).map((name) => path.join(atlasDir, name));
		const hashKey = `${params.hashPrefix}${atlasPath}`;
		const { pngRgbBits } = params.option;
		const fileHash = await makeImageHash(atlasPath, { scales: params.scales, formats, pages, pngRgbBits });
		if (params.option.convertLog) console.log(atlasPath, filesHash[hashKey], fileHash);
		if (filesHash[hashKey] === fileHash && expected.every((file) => existsSync(file))) return expected;
		if (params.option.fileChangeLog) fileLog(`atlas variants "${atlasPath}" started`);

		await mkdir(outputDir, { recursive: true });
		if (originalPath) await writeFile(originalPath, atlasText);
		await Promise.all(
			scaled.map(async ({ variant, atlas }) => {
				await writeFile(path.join(outputDir, variantFileName(atlasName, variant.name)), atlas.text);
				await Promise.all(
					atlas.pages.map((page) =>
						resizeImage(
							path.join(atlasDir, page.source),
							path.join(outputDir, page.target),
							page.width,
							page.height,
							pageFormats(formats, path.extname(page.target)),
							{ pma: page.pma, regions: page.regions, pngRgbBits }
						)
					)
				);
			})
		);
		if (params.option.fileChangeLog) fileLog('add', `${atlasPath} variants`);
		filesHash[hashKey] = fileHash;
		return expected;
	} catch (err) {
		throw new Error(`atlasVariantsProcess ${atlasPath} failed: \n${String(err)}`);
	}
}
