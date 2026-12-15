import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';

export const createProject = () => {
	const root = mkdtempSync(path.join(tmpdir(), 'meta-config-'));
	onTestFinished(() => rmSync(root, { recursive: true }));
	const write = (file: string, value: string) => writeFileSync(path.join(root, file), value);
	return { root, write };
};
