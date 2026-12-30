import path from 'node:path';
import type { ViteDevServer } from 'vite';
import { IMAGE_EXTENSIONS } from './imageVariants';
import { Ext } from './types';

// delay для однократного перезапуска обновления при множественных изменениях файлов(например спайна)
const ASSET_CHANGE_DEBOUNCE_MS = 300;
const extensions = new Set([...IMAGE_EXTENSIONS, Ext.atlas, '.json']);
const events = ['add', 'change', 'unlink'] as const;

export function watchVariants(
	server: ViteDevServer,
	publicDir: string,
	folders: readonly string[],
	refresh: () => Promise<void>,
) {
	const patterns = folders.map((folder) => new RegExp(folder));
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pending: Promise<void> | undefined;
	let wake: (() => void) | undefined;
	let closed = false;
	let dirty = false;

	async function drain() {
		let retry = true;
		while (dirty && !closed) {
			await new Promise<void>((resolve) => {
				wake = resolve;
				timer = setTimeout(resolve, ASSET_CHANGE_DEBOUNCE_MS);
			});
			timer = undefined;
			wake = undefined;
			if (closed) break;
			dirty = false;
			try {
				await refresh();
				retry = true;
			} catch (error) {
				if (dirty) continue;
				if (retry) {
					retry = false;
					dirty = true;
				} else {
					server.config.logger.error(`Failed to refresh atlas variants: ${String(error)}`);
				}
			}
		}
		pending = undefined;
	}

	const onFile = (file: string) => {
		if (!extensions.has(path.extname(file).toLowerCase())) return;
		const relative = path.relative(server.config.publicDir, file);
		if (relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return;
		const source = path.join(publicDir, relative).replaceAll('\\', '/');
		if (!patterns.some((pattern) => pattern.test(source))) return;
		dirty = true;
		timer?.refresh();
		pending ??= drain();
	};

	events.forEach((event) => server.watcher.on(event, onFile));
	return {
		ready: () => pending,
		async close() {
			closed = true;
			for (const event of events) server.watcher.off(event, onFile);
			clearTimeout(timer);
			wake?.();
			await pending;
		},
	};
}
