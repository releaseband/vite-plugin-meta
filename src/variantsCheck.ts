import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { defaultAtlasVariants, getAtlasPageNames, ORIGINAL_VARIANT, variantFileName } from './atlasVariants';
import { getSpritesheetPageNames } from './spritesheetVariants';
import { Ext } from './types';

export const variantImageFormats: ReadonlyArray<Ext> = [Ext.avif, Ext.webp, Ext.png];

export const requiredVariants: ReadonlyArray<string> = [
	ORIGINAL_VARIANT,
	...defaultAtlasVariants.map(({ name }) => name),
];

export function isVariantFile(fileName: string): boolean {
	return /@[a-z]+\.[^.]+$/i.test(path.posix.basename(fileName.replace(/\\/g, '/')));
}

type AssetKind = 'spine' | 'spritesheet' | 'texture';

type VariantAsset = {
	readonly url: string;
	readonly kind: AssetKind;
	readonly atlasFile?: string;
	readonly variants: boolean;
};

const ASSET_KINDS: ReadonlyArray<[string, AssetKind]> = [
	['spineAnimations', 'spine'],
	['spritesheets', 'spritesheet'],
	['spriteAnimations', 'spritesheet'],
	['textures', 'texture'],
];

function toAsset(value: unknown, kind: AssetKind, defaultVariants: boolean): VariantAsset | null {
	if (typeof value === 'string') return { url: value, kind, variants: defaultVariants };
	if (!value || typeof value !== 'object') return null;
	const record = value as Record<string, unknown>;
	if (typeof record.url !== 'string') return null;
	return {
		url: record.url,
		kind,
		atlasFile: typeof record.atlasFile === 'string' ? record.atlasFile : undefined,
		variants: typeof record.variants === 'boolean' ? record.variants : defaultVariants,
	};
}

function collectAssets(config: unknown): Array<VariantAsset> {
	if (!config || typeof config !== 'object') return [];
	const record = config as Record<string, unknown>;
	const defaultVariants = record.variants === true;
	return ASSET_KINDS.flatMap(([key, kind]) => {
		const value = record[key];
		const items = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
		return items.map((item) => toAsset(item, kind, defaultVariants)).filter((asset): asset is VariantAsset => asset !== null);
	});
}

function cleanUrl(url: string): string {
	return url.split('?')[0] ?? url;
}

function atlasBase(asset: VariantAsset): string {
	const url = cleanUrl(asset.url);
	const dir = url.slice(0, url.lastIndexOf('/') + 1);
	const base = asset.atlasFile ? `${dir}${asset.atlasFile}` : url;
	return base.slice(0, base.lastIndexOf('.'));
}

function pageFiles(page: string): ReadonlyArray<string> {
	const ext = path.posix.extname(page).toLowerCase();
	if (ext !== Ext.png) return [page];
	const name = page.slice(0, page.length - ext.length);
	return variantImageFormats.map((format) => `${name}${format}`);
}

function checkVariant(
	asset: VariantAsset,
	variant: string,
	exists: (relativePath: string) => boolean,
	read: (relativePath: string) => string
): ReadonlyArray<string> {
	if (asset.kind === 'texture') {
		if (variant === ORIGINAL_VARIANT) return [];
		return pageFiles(variantFileName(cleanUrl(asset.url), variant))
			.filter((file) => !exists(file))
			.map((file) => `${asset.url} → ${file}`);
	}
	const atlas = `${atlasBase(asset)}@${variant}.atlas`;
	const sheet = variantFileName(cleanUrl(asset.url), variant);
	if (!exists(atlas) && !exists(sheet)) return [`${asset.url} → @${variant}`];
	const file = exists(atlas) ? atlas : sheet;
	const pages = file === atlas ? getAtlasPageNames(read(atlas)) : getSpritesheetPageNames(read(sheet));
	const dir = file.slice(0, file.lastIndexOf('/') + 1);
	return pages
		.flatMap((page) => pageFiles(`${dir}${page}`))
		.filter((file) => !exists(file))
		.map((file) => `${asset.url} → ${file}`);
}

export function findMissingVariants(
	configs: ReadonlyArray<unknown>,
	exists: (relativePath: string) => boolean,
	read: (relativePath: string) => string,
	variants: ReadonlyArray<string> = requiredVariants
): ReadonlyArray<string> {
	const assets = configs.flatMap(collectAssets);
	const atlases = assets.filter((asset) => asset.kind !== 'texture');
	const variantAtlases = new Set(atlases.filter((asset) => asset.variants).map(atlasBase));
	const mixed = atlases
		.filter((asset) => !asset.variants && variantAtlases.has(atlasBase(asset)))
		.map((asset) => `${asset.url} → атлас подключён и с variants, и без`);
	const missing = assets
		.filter((asset) => asset.variants)
		.flatMap((asset) => variants.flatMap((variant) => checkVariant(asset, variant, exists, read)));
	return [...missing, ...mixed];
}

export function checkVariantsDir(dir: string): void {
	const configs = readdirSync(dir)
		.filter((file) => path.extname(file).toLowerCase() === '.json')
		.map((file) => {
			try {
				return JSON.parse(readFileSync(path.join(dir, file), 'utf-8')) as unknown;
			} catch {
				return null;
			}
		});
	const problems = findMissingVariants(
		configs,
		(relativePath) => existsSync(path.join(dir, relativePath)),
		(relativePath) => readFileSync(path.join(dir, relativePath), 'utf-8')
	);
	if (problems.length) throw new Error(`atlas variants check failed:\n${problems.join('\n')}`);
}
