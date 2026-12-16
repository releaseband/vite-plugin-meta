import { readFileSync } from 'node:fs';
import path from 'node:path';

import { type AtlasVariantsParams, getPageNames, isTextureAtlas, processAtlasVariants } from './atlasProcess';
import { defaultAtlasVariants } from './atlasVariants';
import { replaceRoot } from './helpers';
import { IMAGE_EXTENSIONS, processImageVariants } from './imageVariants';
import { checkDir, getFilesPaths, removeFile, transferFile } from './processes';
import { MetaPluginOption, Names } from './types';
import { fileLog } from './utils';
import { checkVariantsDir, findVariantProblems, isVariantFile, variantImageFormats } from './variantsCheck';

const HASH_PREFIX = `${Names.variantsDir}:`;

export default class AtlasVariantsProcess {
	private atlasFiles = new Array<string>();

	private imageFiles = new Array<string>();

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
		const files = getFilesPaths(publicDir)
			.filter((file) => !isVariantFile(file))
			.filter((file) => patterns.some((pattern) => pattern.test(file.replace(/\\/g, '/'))));
		this.atlasFiles = files.filter(isTextureAtlas);
		const pages = new Set(
			this.atlasFiles.flatMap((file) =>
				getPageNames(file, readFileSync(file, 'utf-8')).map((page) => path.join(path.dirname(file), page))
			)
		);
		this.imageFiles = files
			.filter((file) => IMAGE_EXTENSIONS.includes(path.extname(file).toLowerCase()))
			.filter((file) => !pages.has(file));
	}

	public clear(): void {
		this.atlasFiles = new Array<string>();
		this.imageFiles = new Array<string>();
	}

	public resolvePath(relativePath: string): string | null {
		if (!this.enabled) return null;
		const root = path.resolve(this.root);
		const filePath = path.resolve(root, relativePath);
		return filePath.startsWith(`${root}${path.sep}`) ? filePath : null;
	}

	public async process(filesHash: Record<string, string>): Promise<void> {
		const expected = await Promise.all([
			...this.atlasFiles.map((atlasPath) => processAtlasVariants(atlasPath, filesHash, this.atlasParams)),
			...this.imageFiles.map((imagePath) =>
				processImageVariants({
					imagePath,
					outputDir: path.dirname(replaceRoot(imagePath, this.publicDir, this.root, path.sep)),
					scales: this.scales,
					formats: variantImageFormats,
					pngRgbBits: this.option.pngRgbBits,
					filesHash,
					hashKey: `${HASH_PREFIX}${imagePath}`,
				})
			),
		]);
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
			.filter((key) => ![...this.atlasFiles, ...this.imageFiles].includes(key.slice(HASH_PREFIX.length)))
			.forEach((key) => delete filesHash[key]);
	}

	private get atlasParams(): AtlasVariantsParams {
		return {
			publicDir: this.publicDir,
			root: this.root,
			scales: this.scales,
			option: this.option,
			hashPrefix: HASH_PREFIX,
		};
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

	public devProblems(publicDir: string): ReadonlyArray<string> {
		return findVariantProblems([publicDir, this.root]);
	}
}
