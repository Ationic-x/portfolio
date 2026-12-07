/** Global system volume (0–100), driven by the taskbar tray and read by every
 *  sound engine through onVolumeChange(). Persisted per browser; default 100. */
const KEY = 'at-os.volume';

export const volume = $state({ value: load() });

function load(): number {
	if (typeof window === 'undefined') return 100;
	const raw = localStorage.getItem(KEY);
	const parsed = raw === null ? NaN : Number(raw);
	return parsed >= 0 && parsed <= 100 ? parsed : 100;
}

const listeners = new Set<(value: number) => void>();

/** The callback fires on every change and once on subscription with the current value. */
export function onVolumeChange(fn: (value: number) => void): () => void {
	listeners.add(fn);
	fn(volume.value);
	return () => listeners.delete(fn);
}

export function setVolume(value: number): void {
	volume.value = Math.min(100, Math.max(0, Math.round(value)));
	if (typeof window !== 'undefined') localStorage.setItem(KEY, String(volume.value));
	for (const fn of listeners) fn(volume.value);
}
