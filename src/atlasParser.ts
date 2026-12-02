export type Field = {
	readonly prefix: string;
	readonly key: string;
	readonly separator: string;
	readonly values: Array<string>;
};

export type Entry = {
	readonly kind: 'page' | 'region';
	readonly name: string;
	readonly fields: Array<Field>;
};

export type Line = string | Entry;

export const FIELD_PATTERN = /^(\s*)([a-zA-Z]+)(\s*:\s*)(.*)$/;

export function parseField(line: string): Field | null {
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

export function parseAtlas(text: string): Array<Line> {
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

export function getNumbers(entry: Entry, key: string): Array<number> | null {
	const field = entry.fields.find((item) => item.key === key);
	if (!field) return null;
	const numbers = field.values.map(Number);
	return numbers.some(Number.isNaN) ? null : numbers;
}

export function setNumbers(entry: Entry, key: string, numbers: ReadonlyArray<number>): void {
	const field = entry.fields.find((item) => item.key === key);
	if (!field) return;
	field.values.splice(0, field.values.length, ...numbers.map(String));
}

export function stringifyAtlas(lines: ReadonlyArray<Line>): string {
	return lines
		.flatMap((line) => {
			if (typeof line === 'string') return [line];
			return [line.name, ...line.fields.map((field) => `${field.prefix}${field.values.join(field.separator)}`)];
		})
		.join('\n');
}
