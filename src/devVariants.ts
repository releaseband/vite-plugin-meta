const CONTENT_TYPES: Readonly<Record<string, string>> = {
	atlas: 'text/plain; charset=utf-8',
	json: 'application/json; charset=utf-8',
	png: 'image/png',
	webp: 'image/webp',
	avif: 'image/avif',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
};

const VARIANT_REQUEST = new RegExp(`@[a-z]+\\.(${Object.keys(CONTENT_TYPES).join('|')})$`);

export function isVariantRequest(pathname: string): boolean {
	return VARIANT_REQUEST.test(pathname);
}

export function variantContentType(filePath: string): string {
	const ext = filePath.slice(filePath.lastIndexOf('.') + 1).toLowerCase();
	return CONTENT_TYPES[ext] ?? 'application/octet-stream';
}
