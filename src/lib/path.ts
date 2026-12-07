import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

export function staticUrl(file: string): string {
	return asset(file.replace(/^\//, '') as AssetPath);
}