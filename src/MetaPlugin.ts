import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import {
	checkDir,
	convertImage,
	convertAnimation,
	convertSound,
	getAudioDuration,
	getFileInfo,
	getFilesPaths,
	makeHash,
	readConfig,
	removeFile,
	transferFile,
	writeConfig,
	convertVideo,
	imageToolVersion,
	pageFormats,
	resizeImage,
} from './processes';
import {
	AudioOptimizationOptions,
	defaultAudioOptimization,
	Ext,
	MAX_ANIMATION_SIZE,
	MetaPluginOption,
	Names,
	RequiredAudioOptimizationOptions,
	VideoCodecs,
} from './types';
import { createSoundsConfig, createTexturesConfig, createVideoConfig, getBasePath, replaceRoot } from './helpers';
import { fileLog } from './utils';
import {
	ATLAS_VARIANTS_CACHE_VERSION,
	defaultAtlasVariants,
	findMissingVariants,
	getAtlasPageNames,
	isVariantFile,
	ORIGINAL_VARIANT,
	scaleAtlas,
	variantFileName,
	variantImageFormats,
} from './atlasVariants';

const basicVideoSettings = '-pix_fmt yuv420p -map_metadata -1 -movflags +faststart';

function makeAudioOptimization(option: AudioOptimizationOptions = {}): RequiredAudioOptimizationOptions {
	return {
		sampleRate: option.sampleRate ?? defaultAudioOptimization.sampleRate,
		channels: option.channels ?? defaultAudioOptimization.channels,
		mp3Quality: option.mp3Quality ?? defaultAudioOptimization.mp3Quality,
		oggQuality: option.oggQuality ?? defaultAudioOptimization.oggQuality,
		m4aBitrate: option.m4aBitrate ?? defaultAudioOptimization.m4aBitrate,
		m4aVbrQuality: option.m4aVbrQuality ?? defaultAudioOptimization.m4aVbrQuality,
	};
}

function makeFormats(audioOptimization: RequiredAudioOptimizationOptions) {
	const basicSoundSettings = `-vn -y -ar ${audioOptimization.sampleRate} -ac ${audioOptimization.channels}`;
	const m4aQualitySettings =
		audioOptimization.m4aVbrQuality === undefined
			? `-ab ${audioOptimization.m4aBitrate}`
			: `-q:a ${audioOptimization.m4aVbrQuality}`;

	return {
		'.mp3': `${basicSoundSettings} -f mp3 -aq ${audioOptimization.mp3Quality}`,
		'.ogg': `${basicSoundSettings} -acodec libvorbis -f ogg -aq ${audioOptimization.oggQuality}`,
		'.m4a': `${basicSoundSettings} ${m4aQualitySettings} -strict -2`,
		'.mp4': `${basicVideoSettings} -c:a aac -c:v libx264 -crf 24 -preset veryslow -profile:v main`,
		'.av1': `${basicVideoSettings} -c:a libopus -c:v libaom-av1 -crf 34 -b:v 0`,
	};
}

export default class MetaPlugin {
	private configPath?: string;

	private imagesFiles = new Array<string>();

	private soundsFiles = new Array<string>();

	private animationsFiles = new Array<string>();

	private videoFiles = new Array<string>();

	private atlasFiles = new Array<string>();

	private trackDuration: Record<string, number> = {};

	private filesHash: Record<string, string> = {};

	private publicDir = '';

	private readonly option: MetaPluginOption;

	private readonly formats: ReturnType<typeof makeFormats>;

	constructor(option: Partial<MetaPluginOption> = {}) {
		const audioOptimization = makeAudioOptimization(option.audioOptimization);
		this.option = {
			version: option.version ?? '0.0.0',
			metaConfigName: option.metaConfigName ?? Names.metaConfigName,
			hashConfigName: option.hashConfigName ?? Names.hashConfigName,
			storageDir: option.storageDir ?? Names.storageDir,
			selectFilesLog: option.selectFilesLog,
			filesHashLog: option.filesHashLog,
			convertLog: option.convertLog,
			optionLog: option.optionLog,
			publicLog: option.publicLog,
			fileChangeLog: option.fileChangeLog,
			losslessImages: option.losslessImages,
			audioOptimization,
			atlasVariants: option.atlasVariants,
			atlasVariantScales: option.atlasVariantScales ?? defaultAtlasVariants,
			exclude: option.exclude?.map((filePath) => filePath.replaceAll('/', path.sep)) ?? [],
		};
		this.formats = makeFormats(audioOptimization);

		if (option.optionLog) console.log(this.option);
	}

	public selectFiles(publicDir: string): void {
		this.publicDir = publicDir;
		const { exclude, publicLog } = this.option;
		const imagesExt: ReadonlyArray<string> = [Ext.png, Ext.jpg, Ext.jpeg];
		const soundsExt: ReadonlyArray<string> = [Ext.wav];
		const animationsExt: ReadonlyArray<string> = [Ext.gif];
		const videoExt: ReadonlyArray<string> = [Ext.mp4];

		if (publicLog) console.log(publicDir);
		const resultFiles = getFilesPaths(publicDir).reduce(
			([imagesFiles, soundsFiles, animationsFiles, videoFiles], file) => {
				const filePath = file.replace(`${publicDir}${path.sep}`, '');
				const excludedFile = exclude.some((excludedPath) => filePath === excludedPath);
				if (!excludedFile) {
					const extname = path.extname(file).toLowerCase();
					if (imagesExt.includes(extname)) imagesFiles.push(file);
					else if (soundsExt.includes(extname)) soundsFiles.push(file);
					else if (animationsExt.includes(extname)) animationsFiles.push(file);
					else if (videoExt.includes(extname)) videoFiles.push(file);
				}
				return [imagesFiles, soundsFiles, animationsFiles, videoFiles];
			},
			[new Array<string>(), new Array<string>(), new Array<string>(), new Array<string>()]
		);

		[this.imagesFiles, this.soundsFiles, this.animationsFiles, this.videoFiles] = resultFiles;

		const atlasPatterns = this.option.atlasVariants?.map((folderPath) => new RegExp(folderPath)) ?? [];
		this.atlasFiles = getFilesPaths(publicDir)
			.filter((file) => path.extname(file).toLowerCase() === Ext.atlas)
			.filter((file) => !isVariantFile(file))
			.filter((file) => atlasPatterns.some((pattern) => pattern.test(file.replace(/\\/g, '/'))));

		if (this.option.selectFilesLog) {
			console.log(this.imagesFiles, this.soundsFiles, this.animationsFiles, this.videoFiles);
		}
	}

	private async loadHashes(): Promise<void> {
		checkDir(this.option.storageDir);
		const hashConfig = await readConfig(path.join(this.option.storageDir, this.option.hashConfigName));
		if (hashConfig) this.filesHash = hashConfig as Record<string, string>;
		if (this.option.filesHashLog) console.log(this.filesHash);
	}

	public async audioDurationProcess(): Promise<void> {
		const jobs = this.soundsFiles.map(async (soundPath) => {
			try {
				const audioDuration = await getAudioDuration(soundPath);
				let key = getBasePath(soundPath, path.sep);
				if (path.sep !== '/') key = key.replaceAll(path.sep, '/');
				this.trackDuration[key] = audioDuration;
			} catch (err) {
				throw new Error(`audioDurationProcess ${soundPath} failed: \n${String(err)}`);
			}
		});
		await Promise.all(jobs);
	}

	private async imagesConversionProcess(): Promise<void> {
		const patterns = this.option.losslessImages?.map((folderPath) => new RegExp(folderPath)) ?? [];
		const jobs = this.imagesFiles.map(async (imagePath) => {
			try {
				const fileHash = await makeHash(imagePath);
				const forwardSepImagePath = imagePath.replace(/\\/g, '/');
				if (this.option.convertLog) console.log(imagePath, this.filesHash[imagePath], fileHash);
				if (this.filesHash[imagePath] === fileHash) return;
				if (this.option.fileChangeLog) fileLog(`file conversion "${imagePath}" started`);
				const isLossLess = patterns.some((pattern) => pattern.test(forwardSepImagePath));
				await convertImage(imagePath, this.publicDir, this.option.storageDir, isLossLess);
				if (this.option.fileChangeLog) fileLog('add', imagePath);
				this.filesHash[imagePath] = fileHash;
			} catch (err) {
				throw new Error(`imagesConversionProcess failed: \n${String(err)}`);
			}
		});
		await Promise.all(jobs);
	}

	private async soundsConversionProcess(): Promise<void> {
		const jobs = this.soundsFiles.map(async (soundPath) => {
			try {
				const fileHash = `${await makeHash(soundPath)}:${JSON.stringify(this.formats)}`;
				if (this.option.convertLog) console.log(soundPath, this.filesHash[soundPath], fileHash);
				if (this.filesHash[soundPath] === fileHash) return;
				if (this.option.fileChangeLog) fileLog(`file conversion "${soundPath}" started`);
				await convertSound(soundPath, this.publicDir, this.formats, this.option.storageDir);
				if (this.option.fileChangeLog) fileLog('add', soundPath);
				this.filesHash[soundPath] = fileHash;
			} catch (err) {
				throw new Error(`soundsConversionProcess failed: \n${String(err)}`);
			}
		});
		await Promise.all(jobs);
	}

	private async animationConversionProcess(): Promise<void> {
		const jobs = this.animationsFiles.map(async (animationPath) => {
			try {
				const { nb_frames } = await getFileInfo(animationPath);
				const fileHash = await makeHash(animationPath);
				const stats = await stat(animationPath);
				if (stats.size > MAX_ANIMATION_SIZE) {
					console.warn(`animation ${animationPath} exceeds size limit ${stats.size} > ${MAX_ANIMATION_SIZE}`);
				}
				if (this.option.convertLog) console.log(animationPath, this.filesHash[animationPath], fileHash);
				if (this.filesHash[animationPath] === fileHash) return;
				if (this.option.fileChangeLog) fileLog(`file conversion "${animationPath}" started`);
				if (nb_frames && +nb_frames > 50) {
					console.warn(`image "${animationPath}" contains ${nb_frames} frames`);
				}
				await convertAnimation(animationPath, this.publicDir, this.option.storageDir);
				if (this.option.fileChangeLog) fileLog('add', animationPath);
				this.filesHash[animationPath] = fileHash;
			} catch (err) {
				throw new Error(`animationConversionProcess failed: \n${String(err)}`);
			}
		});
		await Promise.all(jobs);
	}

	private async videoConversionProcess(): Promise<void> {
		const jobs = this.videoFiles.map(async (videoPath) => {
			try {
				const fileHash = await makeHash(videoPath);
				if (this.option.convertLog) console.log(videoPath, this.filesHash[videoPath], fileHash);
				if (this.filesHash[videoPath] === fileHash) return;
				if (this.option.fileChangeLog) fileLog(`file conversion "${videoPath}" started`);
				await convertVideo(videoPath, this.publicDir, this.formats, this.option.storageDir);
				if (this.option.fileChangeLog) fileLog('add', videoPath);
				this.filesHash[videoPath] = fileHash;
			} catch (err) {
				throw new Error(`videoConversionProcess failed: \n${String(err)}`);
			}
		});
		await Promise.all(jobs);
	}

	public async writeConfig(prod: boolean, dir: string): Promise<void> {
		const jobs = [this.removeConfig()];
		if (prod) jobs.push(...this.soundsFiles.map((soundPath) => removeFile(soundPath)));
		await Promise.all(jobs);
		const metaConfig = {
			prod,
			gameVersion: this.option.version,
			textures: createTexturesConfig(prod),
			sounds: createSoundsConfig(prod, this.trackDuration),
			video: createVideoConfig(prod),
		};
		this.configPath = path.join(dir, this.option.metaConfigName);
		await writeConfig(this.configPath, metaConfig);
	}

	public async writeHashConfig(): Promise<void> {
		const configPath = path.join(this.option.storageDir, this.option.hashConfigName);
		await writeConfig(configPath, this.filesHash);
	}

	private async checkFiles() {
		const imagesExt: ReadonlyArray<string> = [Ext.png, Ext.avif, Ext.webp];
		const soundsExt: ReadonlyArray<string> = [Ext.m4a, Ext.mp3, Ext.ogg];
		const animationsExt: ReadonlyArray<string> = [Ext.gif, Ext.webp, Ext.avif];
		const videosExt: ReadonlyArray<string> = [Ext.mp4];
		const variantsRoot = this.variantsRoot();
		const storageFiles = getFilesPaths(this.option.storageDir).filter(
			(filePath) => !filePath.startsWith(`${variantsRoot}${path.sep}`)
		);
		const jobs = storageFiles.map(async (filePath) => {
			const extname = path.extname(filePath);
			let newPath = replaceRoot(filePath, this.option.storageDir, this.publicDir, path.sep);
			if (imagesExt.includes(extname)) {
				newPath = newPath.replace(extname, Ext.png);
				if (this.imagesFiles.includes(newPath)) return;
				if (this.animationsFiles.includes(newPath.replace(Ext.png, Ext.gif))) return;
				await removeFile(filePath);
				if (this.option.fileChangeLog) fileLog('remove', filePath);
				delete this.filesHash[newPath];
				return;
			}
			if (soundsExt.includes(extname)) {
				newPath = newPath.replace(extname, Ext.wav);
				if (this.soundsFiles.includes(newPath)) return;
				await removeFile(filePath);
				if (this.option.fileChangeLog) fileLog('remove', filePath);
				delete this.filesHash[newPath];
			}
			if (animationsExt.includes(extname)) {
				newPath = newPath.replace(extname, Ext.gif);
				if (this.animationsFiles.includes(newPath)) return;
				if (this.imagesFiles.includes(newPath.replace(Ext.gif, Ext.png))) return;
				await removeFile(filePath);
				if (this.option.fileChangeLog) fileLog('remove', filePath);
				delete this.filesHash[newPath];
			}
			if (videosExt.includes(extname)) {
				newPath = newPath.replace(`.${VideoCodecs.av1}`, '');
				if (this.videoFiles.includes(newPath)) return;
				await removeFile(filePath);
				if (this.option.fileChangeLog) fileLog('remove', filePath);
				delete this.filesHash[newPath];
			}
		});
		await Promise.all(jobs);
	}

	public async convertProcess(publicDir: string): Promise<void> {
		this.selectFiles(publicDir);
		await this.loadHashes();
		await this.checkFiles();
		await this.imagesConversionProcess();
		await this.soundsConversionProcess();
		await this.animationConversionProcess();
		await this.videoConversionProcess();
		await this.atlasVariantsProcess(variantImageFormats);
		await this.writeHashConfig();
	}

	public async devVariantsProcess(publicDir: string): Promise<void> {
		if (!this.option.atlasVariants?.length) return;
		this.selectFiles(publicDir);
		await this.loadHashes();
		await this.atlasVariantsProcess(variantImageFormats);
		await this.writeHashConfig();
	}

	public resolveVariantPath(relativePath: string): string | null {
		if (!this.option.atlasVariants?.length) return null;
		const variantsRoot = path.resolve(this.variantsRoot());
		const filePath = path.resolve(variantsRoot, relativePath);
		if (!filePath.startsWith(`${variantsRoot}${path.sep}`)) return null;
		return filePath;
	}

	private variantsRoot(): string {
		return path.join(this.option.storageDir, Names.variantsDir);
	}

	private async atlasVariantsProcess(formats: ReadonlyArray<Ext>): Promise<void> {
		const variantsRoot = this.variantsRoot();
		const scales = this.option.atlasVariantScales ?? defaultAtlasVariants;
		const expectedFiles = new Array<string>();

		const jobs = this.atlasFiles.map(async (atlasPath) => {
			try {
				const atlasText = await readFile(atlasPath, { encoding: 'utf-8' });
				const atlasDir = path.dirname(atlasPath);
				const outputDir = path.dirname(replaceRoot(atlasPath, this.publicDir, variantsRoot, path.sep));
				const atlasName = path.basename(atlasPath);
				const pageNames = getAtlasPageNames(atlasText);
				const hasArtistVariant = (variant: string) =>
					existsSync(path.join(atlasDir, variantFileName(atlasName, variant)));
				const writeOriginal = !hasArtistVariant(ORIGINAL_VARIANT);
				const scaled = scales
					.filter((variant) => !hasArtistVariant(variant.name))
					.map((variant) => ({
						variant,
						atlas: scaleAtlas(atlasText, variant.scale, variant.name),
					}));

				const atlasExpected = new Array<string>();
				if (writeOriginal) atlasExpected.push(path.join(outputDir, variantFileName(atlasName, ORIGINAL_VARIANT)));
				scaled.forEach(({ variant, atlas }) => {
					atlasExpected.push(path.join(outputDir, variantFileName(atlasName, variant.name)));
					atlas.pages.forEach((page) => {
						const ext = path.extname(page.target);
						pageFormats(formats, ext).forEach((format) =>
							atlasExpected.push(path.join(outputDir, page.target.replace(ext, format)))
						);
					});
				});
				expectedFiles.push(...atlasExpected);

				const pageHashes = await Promise.all(pageNames.map((pageName) => makeHash(path.join(atlasDir, pageName))));
				const hashKey = `${Names.variantsDir}:${atlasPath}`;
				const fileHash = [
					ATLAS_VARIANTS_CACHE_VERSION,
					await makeHash(atlasPath),
					...pageHashes,
					JSON.stringify(scales),
					formats.join(),
					imageToolVersion,
				].join(':');
				if (this.option.convertLog) console.log(atlasPath, this.filesHash[hashKey], fileHash);
				if (this.filesHash[hashKey] === fileHash && atlasExpected.every((file) => existsSync(file))) return;
				if (this.option.fileChangeLog) fileLog(`atlas variants "${atlasPath}" started`);

				await mkdir(outputDir, { recursive: true });
				if (writeOriginal) {
					await writeFile(path.join(outputDir, variantFileName(atlasName, ORIGINAL_VARIANT)), atlasText);
				}
				await Promise.all(
					scaled.map(async ({ variant, atlas }) => {
						await writeFile(path.join(outputDir, variantFileName(atlasName, variant.name)), atlas.text);
						await Promise.all(
							atlas.pages.map((page) =>
								resizeImage(
									path.join(atlasDir, page.source),
									path.join(outputDir, page.target),
									page.width,
									page.height,
									pageFormats(formats, path.extname(page.target)),
									page.pma
								)
							)
						);
					})
				);
				if (this.option.fileChangeLog) fileLog('add', `${atlasPath} variants`);
				this.filesHash[hashKey] = fileHash;
			} catch (err) {
				throw new Error(`atlasVariantsProcess ${atlasPath} failed: \n${String(err)}`);
			}
		});
		await Promise.all(jobs);

		const staleJobs = getFilesPaths(variantsRoot)
			.filter((filePath) => !expectedFiles.includes(filePath))
			.map(async (filePath) => {
				await removeFile(filePath);
				if (this.option.fileChangeLog) fileLog('remove', filePath);
			});
		await Promise.all(staleJobs);
		Object.keys(this.filesHash)
			.filter((key) => key.startsWith(`${Names.variantsDir}:`))
			.filter((key) => !this.atlasFiles.includes(key.slice(Names.variantsDir.length + 1)))
			.forEach((key) => delete this.filesHash[key]);
	}

	public checkVariants(dir: string): void {
		const configs = readdirSync(dir)
			.filter((file) => path.extname(file).toLowerCase() === '.json')
			.map((file) => {
				try {
					return JSON.parse(readFileSync(path.join(dir, file), 'utf-8')) as unknown;
				} catch {
					return null;
				}
			});
		const problems = findMissingVariants(
			configs,
			(relativePath) => existsSync(path.join(dir, relativePath)),
			(relativePath) => readFileSync(path.join(dir, relativePath), 'utf-8')
		);
		if (problems.length) {
			throw new Error(`atlas variants check failed:\n${problems.join('\n')}`);
		}
	}

	public async transferProcess(): Promise<void> {
		const imagesJobs = this.imagesFiles.map(async (filePath) => {
			const ext = path.extname(filePath);
			const newPath = replaceRoot(filePath, this.publicDir, this.option.storageDir, path.sep);
			await removeFile(filePath);
			await Promise.all([
				transferFile(newPath.replace(ext, Ext.png), filePath.replace(ext, Ext.png)),
				transferFile(newPath.replace(ext, Ext.avif), filePath.replace(ext, Ext.avif)),
				transferFile(newPath.replace(ext, Ext.webp), filePath.replace(ext, Ext.webp)),
			]);
		});
		await Promise.all(imagesJobs);
		const soundJobs = this.soundsFiles.map(async (filePath) => {
			const ext = path.extname(filePath);
			const newPath = replaceRoot(filePath, this.publicDir, this.option.storageDir, path.sep);
			await removeFile(filePath);
			await Promise.all([
				transferFile(newPath.replace(ext, Ext.m4a), filePath.replace(ext, Ext.m4a)),
				transferFile(newPath.replace(ext, Ext.ogg), filePath.replace(ext, Ext.ogg)),
				transferFile(newPath.replace(ext, Ext.mp3), filePath.replace(ext, Ext.mp3)),
			]);
		});
		await Promise.all(soundJobs);
		const animationJobs = this.animationsFiles.map(async (filePath) => {
			const ext = path.extname(filePath);
			const newPath = replaceRoot(filePath, this.publicDir, this.option.storageDir, path.sep);
			await removeFile(filePath);
			await Promise.all([
				transferFile(newPath.replace(ext, Ext.gif), filePath.replace(ext, Ext.gif)),
				transferFile(newPath.replace(ext, Ext.webp), filePath.replace(ext, Ext.webp)),
				transferFile(newPath.replace(ext, Ext.avif), filePath.replace(ext, Ext.avif)),
			]);
		});
		await Promise.all(animationJobs);
		const videoJobs = this.videoFiles.map(async (filePath) => {
			const ext = path.extname(filePath);
			const newPath = replaceRoot(filePath, this.publicDir, this.option.storageDir, path.sep);
			await removeFile(filePath);
			const videoExt = `.${VideoCodecs.av1}${Ext.mp4}`;
			await Promise.all([
				transferFile(newPath.replace(ext, Ext.mp4), filePath.replace(ext, Ext.mp4)),
				transferFile(newPath.replace(ext, videoExt), filePath.replace(ext, videoExt)),
			]);
		});
		await Promise.all(videoJobs);
		const variantsRoot = this.variantsRoot();
		const variantJobs = getFilesPaths(variantsRoot).map(async (filePath) => {
			const outputPath = replaceRoot(filePath, variantsRoot, this.publicDir, path.sep);
			checkDir(path.dirname(outputPath));
			await transferFile(filePath, outputPath);
		});
		await Promise.all(variantJobs);
	}

	public async removeConfig(): Promise<void> {
		if (!this.configPath) return;
		await removeFile(this.configPath);
		this.imagesFiles = new Array<string>();
		this.soundsFiles = new Array<string>();
		this.animationsFiles = new Array<string>();
		this.videoFiles = new Array<string>();
		this.atlasFiles = new Array<string>();
	}
}
