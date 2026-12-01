import path from 'node:path';

import { Ext } from './types';

export type AtlasVariant = {
	readonly name: string;
	readonly scale: number;
};

export const ORIGINAL_VARIANT = 'hd';

export const ATLAS_VARIANTS_CACHE_VERSION = 'v1';

export const defaultAtlasVariants: ReadonlyArray<AtlasVariant> = [{ name: 'sd', scale: 0.5 }];

export type AtlasPage = {
	readonly source: string;
	readonly target: string;
	readonly width: number;
	readonly height: number;
	readonly pma: boolean;
};

export type ScaledAtlas = {
	readonly text: string;
	readonly pages: ReadonlyArray<AtlasPage>;
};

type Field = {
	readonly prefix: string;
	readonly key: string;
	readonly separator: string;
	readonly values: Array<string>;
};

type Entry = {
	readonly kind: 'page' | 'region';
	readonly name: string;
	readonly fields: Array<Field>;
};

type Line = string | Entry;

const FIELD_PATTERN = /^(\s*)([a-zA-Z]+)(\s*:\s*)(.*)$/;

export function variantFileName(fileName: string, variant: string): string {
	const ext = path.posix.extname(fileName);
	return `${fileName.slice(0, fileName.length - ext.length)}@${variant}${ext}`;
}

function parseField(line: string): Field | null {
	const match = FIELD_PATTERN.exec(line);
	if (!match) return null;
	const [, indent = '', key = '', colon = ':', rawValue = ''] = match;
	return {
		prefix: `${indent}${key}${colon}`,
		key,
		separator: /,\s+/.test(rawValue) ? ', ' : ',',
		values: rawValue.split(',').map((value) => value.trim()),
	};
}

function parseAtlas(text: string): Array<Line> {
	const lines: Array<Line> = [];
	let current: Entry | null = null;
	let expectPage = true;

	text.split(/\r?\n/).forEach((line) => {
		if (!line.trim()) {
			lines.push(line);
			current = null;
			expectPage = true;
			return;
		}
		const field = current ? parseField(line) : null;
		if (current && field) {
			current.fields.push(field);
			return;
		}
		current = { kind: expectPage ? 'page' : 'region', name: line, fields: [] };
		expectPage = false;
		lines.push(current);
	});

	return lines;
}

function getNumbers(entry: Entry, key: string): Array<number> | null {
	const field = entry.fields.find((item) => item.key === key);
	if (!field) return null;
	const numbers = field.values.map(Number);
	return numbers.some(Number.isNaN) ? null : numbers;
}

function setNumbers(entry: Entry, key: string, numbers: ReadonlyArray<number>): void {
	const field = entry.fields.find((item) => item.key === key);
	if (!field) return;
	field.values.splice(0, field.values.length, ...numbers.map(String));
}

function isRotated(entry: Entry): boolean {
	const field = entry.fields.find((item) => item.key === 'rotate');
	const value = field?.values[0];
	return value === 'true' || value === '90' || value === '270';
}

function scalePage(entry: Entry, scale: number, variant: string): AtlasPage {
	const [width = 0, height = 0] = getNumbers(entry, 'size') ?? [];
	if (!width || !height) throw new Error(`atlas page "${entry.name}" has no size`);
	const pmaField = entry.fields.find((item) => item.key === 'pma');
	const page: AtlasPage = {
		source: entry.name,
		target: variantFileName(entry.name, variant),
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
		pma: pmaField?.values[0] === 'true',
	};
	setNumbers(entry, 'size', [page.width, page.height]);
	return page;
}

function scaleEdge(start: number, length: number, scale: number, limit: number): [number, number] {
	let scaledStart = Math.round(start * scale);
	const scaledEnd = Math.min(limit, Math.round((start + length) * scale));
	if (scaledEnd - scaledStart < 1) scaledStart = Math.max(0, scaledEnd - 1);
	return [scaledStart, Math.max(1, scaledEnd - scaledStart)];
}

function scaleRegion(entry: Entry, scale: number, page: AtlasPage): void {
	const bounds = getNumbers(entry, 'bounds');
	const xy = getNumbers(entry, 'xy');
	const size = getNumbers(entry, 'size');
	const [x = 0, y = 0, width = 0, height = 0] = bounds ?? [...(xy ?? []), ...(size ?? [])];
	const rotated = isRotated(entry);
	const [packedWidth, packedHeight] = rotated ? [height, width] : [width, height];
	const [newX, newPackedWidth] = scaleEdge(x, packedWidth, scale, page.width);
	const [newY, newPackedHeight] = scaleEdge(y, packedHeight, scale, page.height);
	const [newWidth, newHeight] = rotated ? [newPackedHeight, newPackedWidth] : [newPackedWidth, newPackedHeight];

	if (bounds) setNumbers(entry, 'bounds', [newX, newY, newWidth, newHeight]);
	if (xy) setNumbers(entry, 'xy', [newX, newY]);
	if (size) setNumbers(entry, 'size', [newWidth, newHeight]);

	const offsets = getNumbers(entry, 'offsets');
	const orig = getNumbers(entry, 'orig');
	const offset = getNumbers(entry, 'offset');
	const [offsetX = 0, offsetY = 0, origWidth = width, origHeight = height] = offsets ?? [
		...(offset ?? [0, 0]),
		...(orig ?? [width, height]),
	];
	const newOffsetX = Math.round(offsetX * scale);
	const newOffsetY = Math.round(offsetY * scale);
	const newOrigWidth = Math.max(Math.round(origWidth * scale), newOffsetX + newWidth);
	const newOrigHeight = Math.max(Math.round(origHeight * scale), newOffsetY + newHeight);

	if (offsets) setNumbers(entry, 'offsets', [newOffsetX, newOffsetY, newOrigWidth, newOrigHeight]);
	if (offset) setNumbers(entry, 'offset', [newOffsetX, newOffsetY]);
	if (orig) setNumbers(entry, 'orig', [newOrigWidth, newOrigHeight]);

	['split', 'pad'].forEach((key) => {
		const numbers = getNumbers(entry, key);
		if (numbers)
			setNumbers(
				entry,
				key,
				numbers.map((value) => Math.round(value * scale))
			);
	});
}

function stringifyAtlas(lines: ReadonlyArray<Line>): string {
	return lines
		.flatMap((line) => {
			if (typeof line === 'string') return [line];
			return [line.name, ...line.fields.map((field) => `${field.prefix}${field.values.join(field.separator)}`)];
		})
		.join('\n');
}

export function scaleAtlas(text: string, scale: number, variant: string): ScaledAtlas {
	const lines = parseAtlas(text);
	const pages = new Array<AtlasPage>();
	let page: AtlasPage | null = null;

	lines.forEach((line) => {
		if (typeof line === 'string') return;
		if (line.kind === 'page') {
			page = scalePage(line, scale, variant);
			pages.push(page);
			Object.assign(line, { name: page.target });
			return;
		}
		if (!page) throw new Error(`atlas region "${line.name}" has no page`);
		scaleRegion(line, scale, page);
	});

	return { text: stringifyAtlas(lines), pages };
}

export function getAtlasPageNames(text: string): ReadonlyArray<string> {
	return parseAtlas(text)
		.filter((line): line is Entry => typeof line !== 'string' && line.kind === 'page')
		.map((entry) => entry.name);
}

export const variantImageFormats: ReadonlyArray<Ext> = [Ext.avif, Ext.webp, Ext.png];

export const requiredVariants: ReadonlyArray<string> = [
	ORIGINAL_VARIANT,
	...defaultAtlasVariants.map(({ name }) => name),
];

export function isVariantFile(fileName: string): boolean {
	return /@[a-z]+\.[^.]+$/i.test(path.posix.basename(fileName.replace(/\\/g, '/')));
}

type VariantAsset = {
	readonly url: string;
	readonly atlasFile?: string;
	readonly variants: boolean;
};

function toAsset(value: unknown): VariantAsset | null {
	if (typeof value === 'string') return value.endsWith('.json') ? { url: value, variants: false } : null;
	if (!value || typeof value !== 'object') return null;
	const record = value as Record<string, unknown>;
	if (typeof record.url !== 'string') return null;
	return {
		url: record.url,
		atlasFile: typeof record.atlasFile === 'string' ? record.atlasFile : undefined,
		variants: record.variants === true,
	};
}

function collectAssets(value: unknown, result: Array<VariantAsset>): Array<VariantAsset> {
	if (Array.isArray(value)) {
		value.forEach((item) => {
			const asset = toAsset(item);
			if (asset) result.push(asset);
			else collectAssets(item, result);
		});
		return result;
	}
	if (value && typeof value === 'object') Object.values(value).forEach((item) => collectAssets(item, result));
	return result;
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
	const atlas = `${atlasBase(asset)}@${variant}.atlas`;
	if (!exists(atlas)) {
		return exists(variantFileName(cleanUrl(asset.url), variant)) ? [] : [`${asset.url} → @${variant}`];
	}
	const dir = atlas.slice(0, atlas.lastIndexOf('/') + 1);
	return getAtlasPageNames(read(atlas))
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
	const assets = configs.flatMap((config) => collectAssets(config, []));
	const variantAtlases = new Set(assets.filter((asset) => asset.variants).map(atlasBase));
	const mixed = assets
		.filter((asset) => !asset.variants && variantAtlases.has(atlasBase(asset)))
		.map((asset) => `${asset.url} → атлас подключён и с variants, и без`);
	const missing = assets
		.filter((asset) => asset.variants)
		.flatMap((asset) => variants.flatMap((variant) => checkVariant(asset, variant, exists, read)));
	return [...missing, ...mixed];
}
