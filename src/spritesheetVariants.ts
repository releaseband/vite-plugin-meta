import { type AtlasPage, type ScaledAtlas, scaleEdge, variantFileName } from './atlasVariants';

type Rect = { x: number; y: number; w: number; h: number };

type Size = { w: number; h: number };

type Borders = { left: number; top: number; right: number; bottom: number };

type Frame = {
	frame: Rect;
	rotated?: boolean;
	spriteSourceSize?: Rect;
	sourceSize?: Size;
	borders?: Borders;
};

type Spritesheet = {
	frames: Record<string, Frame> | Array<Frame>;
	meta: { image: string; size?: Size; scale?: string | number; related_multi_packs?: Array<string> };
};

function isSpritesheet(value: unknown): value is Spritesheet {
	if (!value || typeof value !== 'object') return false;
	const { frames, meta } = value as { frames?: unknown; meta?: { image?: unknown } };
	return typeof meta?.image === 'string' && !!frames && typeof frames === 'object';
}

export function parseSpritesheet(text: string): Spritesheet | null {
	try {
		const value: unknown = JSON.parse(text);
		return isSpritesheet(value) ? value : null;
	} catch {
		return null;
	}
}

export function getSpritesheetPageNames(text: string): ReadonlyArray<string> {
	const sheet = parseSpritesheet(text);
	return sheet ? [sheet.meta.image] : [];
}

function scaleFrame(frame: Frame, scale: number, page: AtlasPage): void {
	const { x, y, w, h } = frame.frame;
	const [packedWidth, packedHeight] = frame.rotated ? [h, w] : [w, h];
	const [newX, newPackedWidth] = scaleEdge(x, packedWidth, scale, page.width);
	const [newY, newPackedHeight] = scaleEdge(y, packedHeight, scale, page.height);
	page.regions.push({
		from: { x, y, width: packedWidth, height: packedHeight },
		to: { x: newX, y: newY, width: newPackedWidth, height: newPackedHeight },
	});

	const [newWidth, newHeight] = frame.rotated ? [newPackedHeight, newPackedWidth] : [newPackedWidth, newPackedHeight];
	frame.frame = { x: newX, y: newY, w: newWidth, h: newHeight };

	const source = frame.spriteSourceSize ?? { x: 0, y: 0, w, h };
	const offsetX = Math.round(source.x * scale);
	const offsetY = Math.round(source.y * scale);
	frame.spriteSourceSize = { x: offsetX, y: offsetY, w: newWidth, h: newHeight };

	const size = frame.sourceSize ?? { w, h };
	frame.sourceSize = {
		w: Math.max(Math.round(size.w * scale), offsetX + newWidth),
		h: Math.max(Math.round(size.h * scale), offsetY + newHeight),
	};

	if (frame.borders) {
		const { left, top, right, bottom } = frame.borders;
		frame.borders = {
			left: Math.round(left * scale),
			top: Math.round(top * scale),
			right: Math.round(right * scale),
			bottom: Math.round(bottom * scale),
		};
	}
}

export function scaleSpritesheet(text: string, scale: number, variant: string): ScaledAtlas {
	const sheet = parseSpritesheet(text);
	if (!sheet) throw new Error('not a spritesheet');
	const { meta } = sheet;
	if (!meta.size?.w || !meta.size.h) throw new Error(`spritesheet "${meta.image}" has no size`);

	const page: AtlasPage = {
		source: meta.image,
		target: variantFileName(meta.image, variant),
		width: Math.max(1, Math.round(meta.size.w * scale)),
		height: Math.max(1, Math.round(meta.size.h * scale)),
		pma: false,
		regions: [],
	};
	Object.values(sheet.frames).forEach((frame) => scaleFrame(frame, scale, page));

	meta.image = page.target;
	meta.size = { w: page.width, h: page.height };
	meta.scale = String((Number(meta.scale ?? 1) || 1) * scale);
	if (meta.related_multi_packs) {
		meta.related_multi_packs = meta.related_multi_packs.map((name) => variantFileName(name, variant));
	}
	return { text: JSON.stringify(sheet), pages: [page] };
}
