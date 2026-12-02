import { getNumbers, parseAtlas } from './atlasParser';

const MIN_REGION_SIZE = 32;

const SCALE_TOLERANCE = 0.15;

const LIST_LIMIT = 5;

function regionSizes(text: string): Map<string, [number, number]> {
	const regions = new Map<string, [number, number]>();
	parseAtlas(text).forEach((line) => {
		if (typeof line === 'string' || line.kind !== 'region') return;
		const original = getNumbers(line, 'offsets')?.slice(2) ?? getNumbers(line, 'orig');
		const packed = getNumbers(line, 'bounds')?.slice(2) ?? getNumbers(line, 'size');
		const [width = 0, height = 0] = original ?? packed ?? [];
		regions.set(line.name, [width, height]);
	});
	return regions;
}

const listOf = (names: ReadonlyArray<string>) =>
	names.slice(0, LIST_LIMIT).join(', ') + (names.length > LIST_LIMIT ? ` и ещё ${names.length - LIST_LIMIT}` : '');

export function compareAtlasVariants(original: string, variant: string): ReadonlyArray<string> {
	const base = regionSizes(original);
	const scaled = regionSizes(variant);
	const missing = [...base.keys()].filter((name) => !scaled.has(name));
	const extra = [...scaled.keys()].filter((name) => !base.has(name));

	const ratios = [...base]
		.filter(([name, [width, height]]) => scaled.has(name) && Math.min(width, height) >= MIN_REGION_SIZE)
		.map(([name, [width, height]]) => {
			const [scaledWidth = 0, scaledHeight = 0] = scaled.get(name) ?? [];
			return { name, x: scaledWidth / width, y: scaledHeight / height };
		});
	const sorted = ratios.map(({ x }) => x).sort((a, b) => a - b);
	const median = sorted[sorted.length >> 1] ?? 1;
	const resized = ratios
		.filter(
			({ x, y }) => Math.abs(x - median) > median * SCALE_TOLERANCE || Math.abs(y - median) > median * SCALE_TOLERANCE
		)
		.map(({ name }) => name);

	return [
		...(missing.length ? [`нет регионов из hd: ${listOf(missing)}`] : []),
		...(extra.length ? [`лишние регионы, которых нет в hd: ${listOf(extra)}`] : []),
		...(resized.length ? [`пропорции не совпадают с hd: ${listOf(resized)}`] : []),
	];
}
