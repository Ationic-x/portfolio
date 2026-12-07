import * as THREE from 'three';

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export const randBetween = (min: number, max: number) => min + Math.random() * (max - min);

/** Flat circle geometry on the xy plane (LineLoop friendly). */
export function circleGeo(r: number): THREE.BufferGeometry {
	const pts: THREE.Vector3[] = [];
	for (let i = 0; i < 48; i++) {
		const a = (i / 48) * Math.PI * 2;
		pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
	}
	return new THREE.BufferGeometry().setFromPoints(pts);
}
