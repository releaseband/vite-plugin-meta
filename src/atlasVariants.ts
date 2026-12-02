import path from 'node:path';

import { type Entry, getNumbers, parseAtlas, setNumbers, stringifyAtlas } from './atlasParser';

export type AtlasVariant = {
	readonly name: string;
	readonly scale: number;
};

export const ORIGINAL_VARIANT = 'hd';

export const ATLAS_VARIANTS_CACHE_VERSION = 'v3';

export const defaultAtlasVariants: ReadonlyArray<AtlasVariant> = [{ name: 'sd', scale: 0.5 }];

export type Rect = {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
};

export type AtlasRegion = {
	readonly from: Rect;
	readonly to: Rect;
};

export type AtlasPage = {
	readonly source: string;
	readonly target: string;
	readonly width: number;
	readonly height: number;
	readonly pma: boolean;
	readonly regions: Array<AtlasRegion>;
};

export type ScaledAtlas = {
	readonly text: string;
	readonly pages: ReadonlyArray<AtlasPage>;
};

export function variantFileName(fileName: string, variant: string): string {
	const ext = path.posix.extname(fileName);
	return `${fileName.slice(0, fileName.length - ext.length)}@${variant}${ext}`;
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
		regions: [],
	};
	setNumbers(entry, 'size', [page.width, page.height]);
	return page;
}

export function scaleEdge(start: number, length: number, scale: number, limit: number): [number, number] {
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
	if (packedWidth > 0 && packedHeight > 0) {
		page.regions.push({
			from: { x, y, width: packedWidth, height: packedHeight },
			to: { x: newX, y: newY, width: newPackedWidth, height: newPackedHeight },
		});
	}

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
