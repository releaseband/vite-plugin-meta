import { describe, expect, it } from 'vitest';

import { isVariantRequest, variantContentType } from '../src/devVariants';

describe('dev variants middleware', () => {
	it.each([
		['/animations/symbols/symbols@sd.atlas', true],
		['/animations/poster_coins/coins@sd.json', true],
		['/textures/bg@sd.jpg', true],
		['/textures/bg@sd.avif', true],
		['/animations/symbols/symbols.json', false],
		['/sounds/win@sd.ogg', false],
	])('serves %s: %s', (pathname, served) => {
		expect(isVariantRequest(pathname)).toBe(served);
	});

	it('sends a proper content type for spritesheets and jpg', () => {
		expect(variantContentType('coins@sd.json')).toBe('application/json; charset=utf-8');
		expect(variantContentType('bg@sd.JPG')).toBe('image/jpeg');
	});
});
