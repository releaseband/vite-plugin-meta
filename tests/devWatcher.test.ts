import { EventEmitter } from 'node:events';
import path from 'node:path';
import type { ViteDevServer } from 'vite';
import { afterEach, expect, it, vi } from 'vitest';
import { watchVariants } from '../src/devWatcher';

afterEach(() => {
	vi.useRealTimers();
});

function setup(refresh = vi.fn(async () => {})) {
	vi.useFakeTimers();
	const watcher = new EventEmitter();
	const publicDir = path.resolve('public');
	const logger = { error: vi.fn() };
	const server = { watcher, config: { publicDir, logger } } as unknown as ViteDevServer;
	const variants = watchVariants(server, 'public', ['^public/animations/'], refresh);
	const emit = (event: string, file: string) => {
		watcher.emit(event, path.resolve(publicDir, 'animations', file));
	};
	return { variants, emit, refresh, logger };
}

it('waits for one export and ignores files outside configured folders', async () => {
	const { variants, emit, refresh } = setup();
	emit('change', '../textures/icon.png');
	emit('add', '../../resourceCache/variants/animations/a@sd.png');
	emit('change', 'sound.wav');
	expect(variants.ready()).toBeUndefined();
	emit('unlink', 'old.png');
	const ready = variants.ready();
	emit('add', 'new.png');
	emit('change', 'hero.atlas');
	emit('change', 'hero.json');
	expect(ready).toBeInstanceOf(Promise);
	expect(refresh).not.toHaveBeenCalled();
	await vi.runAllTimersAsync();
	await ready;
	expect(refresh).toHaveBeenCalledOnce();
	await variants.close();
});

it('queues changes during conversion and keeps requests waiting for both passes', async () => {
	let finish!: () => void;
	const first = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const { variants, emit, refresh } = setup(vi.fn(async () => {}).mockReturnValueOnce(first));
	emit('change', 'hero.png');
	const served = vi.fn();
	variants.ready()?.then(served);
	await vi.runAllTimersAsync();
	emit('unlink', 'old.atlas');
	await vi.runAllTimersAsync();
	expect(refresh).toHaveBeenCalledOnce();
	expect(served).not.toHaveBeenCalled();
	finish();
	await vi.runAllTimersAsync();
	expect(refresh).toHaveBeenCalledTimes(2);
	expect(served).toHaveBeenCalledOnce();
	await variants.close();
});

it('retries an incomplete export and cancels pending work on shutdown', async () => {
	const { variants, emit, refresh, logger } = setup();
	refresh.mockRejectedValueOnce(new Error('missing page'));
	emit('add', 'hero.atlas');
	await vi.runAllTimersAsync();
	expect(refresh).toHaveBeenCalledTimes(2);
	expect(logger.error).not.toHaveBeenCalled();
	emit('change', 'hero.json');
	await variants.close();
	emit('change', 'hero.png');
	await vi.runAllTimersAsync();
	expect(refresh).toHaveBeenCalledTimes(2);
});

it('reports a persistent error once and resumes on the next export', async () => {
	const { variants, emit, refresh, logger } = setup();
	refresh.mockRejectedValue(new Error('missing page'));
	emit('change', 'hero.atlas');
	await vi.runAllTimersAsync();
	expect(logger.error).toHaveBeenCalledOnce();
	expect(variants.ready()).toBeUndefined();
	refresh.mockResolvedValue(undefined);
	emit('add', 'hero.png');
	await vi.runAllTimersAsync();
	expect(refresh).toHaveBeenCalledTimes(3);
	expect(logger.error).toHaveBeenCalledOnce();
	await variants.close();
});
