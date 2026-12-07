import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

/** URL of a file in static/, with the deploy base path applied. */
export function staticUrl(file: string): string {
	return asset(file.replace(/^\//, '') as AssetPath);
}
