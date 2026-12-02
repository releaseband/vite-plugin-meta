import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
	ATLAS_VARIANTS_CACHE_VERSION,
	defaultAtlasVariants,
	getAtlasPageNames,
	ORIGINAL_VARIANT,
	scaleAtlas,
	variantFileName,
} from './atlasVariants';
import { replaceRoot } from './helpers';
import { checkDir, getFilesPaths, makeHash, removeFile, transferFile } from './processes';
import { imageToolVersion, pageFormats, resizeImage } from './resizeImage';
import { getSpritesheetPageNames, parseSpritesheet, scaleSpritesheet } from './spritesheetVariants';
import { Ext, MetaPluginOption, Names } from './types';
import { fileLog } from './utils';
import { checkVariantsDir, isVariantFile, variantImageFormats } from './variantsCheck';

const HASH_PREFIX = `${Names.variantsDir}:`;

const isSpritesheetFile = (file: string) => path.extname(file).toLowerCase() === '.json';

const isTextureAtlas = (file: string) =>
	path.extname(file).toLowerCase() === Ext.atlas ||
	(isSpritesheetFile(file) && parseSpritesheet(readFileSync(file, 'utf-8')) !== null);

const scaleTextureAtlas = (file: string, text: string, scale: number, variant: string) =>
	isSpritesheetFile(file) ? scaleSpritesheet(text, scale, variant) : scaleAtlas(text, scale, variant);

const getPageNames = (file: string, text: string) =>
	isSpritesheetFile(file) ? getSpritesheetPageNames(text) : getAtlasPageNames(text);

export default class AtlasVariantsProcess {
	private atlasFiles = new Array<string>();

	private publicDir = '';

	constructor(private readonly option: MetaPluginOption) {}

	get enabled(): boolean {
		return Boolean(this.option.atlasVariants?.length);
	}

	get root(): string {
		return path.join(this.option.storageDir, Names.variantsDir);
	}

	private get scales() {
		return this.option.atlasVariantScales ?? defaultAtlasVariants;
	}

	public selectFiles(publicDir: string): void {
		this.publicDir = publicDir;
		const patterns = this.option.atlasVariants?.map((folderPath) => new RegExp(folderPath)) ?? [];
		this.atlasFiles = getFilesPaths(publicDir)
			.filter((file) => !isVariantFile(file))
			.filter((file) => patterns.some((pattern) => pattern.test(file.replace(/\\/g, '/'))))
			.filter(isTextureAtlas);
	}

	public clear(): void {
		this.atlasFiles = new Array<string>();
	}

	public resolvePath(relativePath: string): string | null {
		if (!this.enabled) return null;
		const root = path.resolve(this.root);
		const filePath = path.resolve(root, relativePath);
		return filePath.startsWith(`${root}${path.sep}`) ? filePath : null;
	}

	public async process(filesHash: Record<string, string>): Promise<void> {
		const expected = await Promise.all(this.atlasFiles.map((atlasPath) => this.processAtlas(atlasPath, filesHash)));
		const expectedFiles = expected.flat();

		await Promise.all(
			getFilesPaths(this.root)
				.filter((filePath) => !expectedFiles.includes(filePath))
				.map(async (filePath) => {
					await removeFile(filePath);
					if (this.option.fileChangeLog) fileLog('remove', filePath);
				})
		);
		Object.keys(filesHash)
			.filter((key) => key.startsWith(HASH_PREFIX))
			.filter((key) => !this.atlasFiles.includes(key.slice(HASH_PREFIX.length)))
			.forEach((key) => delete filesHash[key]);
	}

	private async processAtlas(atlasPath: string, filesHash: Record<string, string>): Promise<Array<string>> {
		try {
			const formats = variantImageFormats;
			const atlasText = await readFile(atlasPath, { encoding: 'utf-8' });
			const atlasDir = path.dirname(atlasPath);
			const outputDir = path.dirname(replaceRoot(atlasPath, this.publicDir, this.root, path.sep));
			const atlasName = path.basename(atlasPath);
			const hasArtistVariant = (variant: string) =>
				existsSync(path.join(atlasDir, variantFileName(atlasName, variant)));
			const originalPath = hasArtistVariant(ORIGINAL_VARIANT)
				? null
				: path.join(outputDir, variantFileName(atlasName, ORIGINAL_VARIANT));
			const scaled = this.scales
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

			const pageHashes = await Promise.all(
				getPageNames(atlasPath, atlasText).map((pageName) => makeHash(path.join(atlasDir, pageName)))
			);
			const hashKey = `${HASH_PREFIX}${atlasPath}`;
			const fileHash = [
				ATLAS_VARIANTS_CACHE_VERSION,
				await makeHash(atlasPath),
				...pageHashes,
				JSON.stringify(this.scales),
				formats.join(),
				imageToolVersion,
			].join(':');
			if (this.option.convertLog) console.log(atlasPath, filesHash[hashKey], fileHash);
			if (filesHash[hashKey] === fileHash && expected.every((file) => existsSync(file))) return expected;
			if (this.option.fileChangeLog) fileLog(`atlas variants "${atlasPath}" started`);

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
								page.pma,
								page.regions
							)
						)
					);
				})
			);
			if (this.option.fileChangeLog) fileLog('add', `${atlasPath} variants`);
			filesHash[hashKey] = fileHash;
			return expected;
		} catch (err) {
			throw new Error(`atlasVariantsProcess ${atlasPath} failed: \n${String(err)}`);
		}
	}

	public async transfer(): Promise<void> {
		await Promise.all(
			getFilesPaths(this.root).map(async (filePath) => {
				const outputPath = replaceRoot(filePath, this.root, this.publicDir, path.sep);
				checkDir(path.dirname(outputPath));
				await transferFile(filePath, outputPath);
			})
		);
	}

	public check(dir: string): void {
		checkVariantsDir(dir);
	}
}
