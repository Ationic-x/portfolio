/** Arcade audio on Web Audio: one shared AudioContext (suspending it freezes
 *  everything) and looped-buffer music, since the <audio> loop is not gapless. */
import { AUDIO_DIR, AUDIO_FILES, type AudioName, type SfxName } from './config';
import { onVolumeChange, volume } from '../os/volume.svelte';
import type { GameState } from './types';

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let musicBuffer: AudioBuffer | null = null;
const sfxBuffers: Partial<Record<SfxName, AudioBuffer>> = {};
let musicSource: AudioBufferSourceNode | null = null;
let ready = false;
let lastState: GameState = 'attract';
let unsubVolume: (() => void) | null = null;

export function initAudio(): void {
	if (ready) return;
	ready = true;
	const context = new AudioContext();
	ctx = context;
	masterGain = context.createGain();
	masterGain.gain.value = volume.value / 100;
	masterGain.connect(context.destination);
	musicGain = context.createGain();
	musicGain.gain.value = 0.55;
	musicGain.connect(masterGain);
	sfxGain = context.createGain();
	sfxGain.connect(masterGain);
	context.resume().catch(() => {});
	// smooth master-volume rides from the tray slider (and future sources)
	unsubVolume = onVolumeChange((value) => {
		if (masterGain && ctx) masterGain.gain.setTargetAtTime(value / 100, ctx.currentTime, 0.03);
	});
	// decode the four files once and sync (they start if already playing)
	(Object.keys(AUDIO_FILES) as AudioName[]).forEach((name) => {
		fetch(AUDIO_DIR + AUDIO_FILES[name])
			.then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
			.then((raw) => context.decodeAudioData(raw))
			.then((buffer) => {
				if (name === 'musica') musicBuffer = buffer;
				else sfxBuffers[name as SfxName] = buffer;
				syncAudio(lastState);
			})
			.catch(() => {
				// missing file: that sound just never plays
			});
	});
}

function startMusic(): void {
	if (!ctx || !musicGain || !musicBuffer) return;
	try {
		musicSource?.stop();
	} catch {
	}
	const src = ctx.createBufferSource();
	src.buffer = musicBuffer;
	src.loop = true;
	src.connect(musicGain);
	src.start();
	musicSource = src;
}

function stopMusic(): void {
	try {
		musicSource?.stop();
	} catch {
	}
	musicSource = null;
}

/** Pause suspends the context; death stops the music but keeps it running for the jingle. */
export function syncAudio(state: GameState): void {
	lastState = state;
	if (!ctx) return;
	if (state === 'playing' || state === 'victory') {
		ctx.resume().catch(() => {});
		if (musicBuffer && !musicSource) startMusic();
	} else if (state === 'over') {
		stopMusic();
	} else {
		// paused / attract: everything frozen
		ctx.suspend().catch(() => {});
	}
}

/** One-shot effect on the shared context (pause silences it too); silent if missing. */
export function playSfx(name: SfxName, volume: number): void {
	if (!ctx || !sfxGain || ctx.state !== 'running') return;
	const buf = sfxBuffers[name];
	if (!buf) return;
	const src = ctx.createBufferSource();
	src.buffer = buf;
	const g = ctx.createGain();
	g.gain.value = volume;
	src.connect(g).connect(sfxGain);
	src.start();
}

/** Full teardown when the game window closes. */
export function disposeAudio(): void {
	try {
		musicSource?.stop();
	} catch {
	}
	unsubVolume?.();
	unsubVolume = null;
	try {
		masterGain?.disconnect();
	} catch {
	}
	ctx?.close().catch(() => {});
	musicSource = null;
	musicBuffer = null;
	musicGain = null;
	sfxGain = null;
	masterGain = null;
	ctx = null;
	ready = false;
}

/** Current master gain (0–1), exposed so settings can be checked without playing. */
export function masterVolume(): number {
	return masterGain ? masterGain.gain.value : volume.value / 100;
}
