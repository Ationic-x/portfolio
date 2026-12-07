/** The 20 boss scripts: weapons (see patterns.ts), dance frequencies and amplitudes,
 *  silhouette and color; past boss 20 they repeat with a rising tier. */
import { circleGeo } from './utils';
import * as THREE from 'three';

export interface BossScript {
	weapons: number[];
	fx: number;
	fy: number;
	ax: number;
	ay: number;
	color: number;
	geo: number; // 0 octahedron · 1 icosahedron · 2 box · 3 tetrahedron
}

/** The four core silhouettes, swapped on every boss spawn. */
export const BOSS_GEOS: THREE.EdgesGeometry[] = [
	new THREE.EdgesGeometry(new THREE.OctahedronGeometry(2.5, 0)),
	new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.2, 0)),
	new THREE.EdgesGeometry(new THREE.BoxGeometry(3, 3, 3)),
	new THREE.EdgesGeometry(new THREE.TetrahedronGeometry(2.9, 0))
];

/** Display model of a boss (script color + gold ring + pods) for the bestiary. */
export function buildBossModel(scriptIndex: number): THREE.Group {
	const script = SCRIPTS[scriptIndex % SCRIPTS.length];
	const core = new THREE.LineSegments(
		BOSS_GEOS[script.geo],
		new THREE.LineBasicMaterial({ color: script.color })
	);
	const ring = new THREE.LineLoop(
		circleGeo(3.7),
		new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85 })
	);
	const pods: THREE.LineSegments[] = [];
	for (let i = 0; i < 2; i++) {
		pods.push(
			new THREE.LineSegments(
				new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.55, 0)),
				new THREE.LineBasicMaterial({ color: 0xffffff })
			)
		);
	}
	pods[0].position.set(0, 1.4, 0);
	pods[1].position.set(0, -1.4, 0);
	const g = new THREE.Group();
	g.add(core, ring, ...pods);
	return g;
}

export const SCRIPTS: BossScript[] = [
	{ weapons: [0, 3], fx: 0.8, fy: 1.2, ax: 3.2, ay: 1.4, color: 0xff4f6d, geo: 0 },
	{ weapons: [1, 0], fx: 0.6, fy: 1.4, ax: 4.2, ay: 1.6, color: 0xff8a3c, geo: 1 },
	{ weapons: [2, 1], fx: 1.0, fy: 0.9, ax: 3.6, ay: 2.0, color: 0xffd166, geo: 2 },
	{ weapons: [3, 2], fx: 1.3, fy: 1.0, ax: 4.6, ay: 1.3, color: 0x7dff8a, geo: 3 },
	{ weapons: [5, 0], fx: 0.5, fy: 0.8, ax: 4.8, ay: 1.5, color: 0x35e0e8, geo: 0 },
	{ weapons: [4, 1], fx: 1.1, fy: 1.5, ax: 3.8, ay: 1.8, color: 0xff6ad5, geo: 1 },
	{ weapons: [6, 3], fx: 0.7, fy: 1.3, ax: 3.4, ay: 2.1, color: 0xc7a6ff, geo: 2 },
	{ weapons: [7, 1], fx: 1.2, fy: 0.8, ax: 4.9, ay: 1.4, color: 0x5595f2, geo: 3 },
	{ weapons: [8, 2], fx: 0.9, fy: 1.6, ax: 3.5, ay: 1.7, color: 0xeafcff, geo: 0 },
	{ weapons: [5, 4], fx: 1.4, fy: 1.1, ax: 4.4, ay: 2.0, color: 0xff3b30, geo: 1 },
	{ weapons: [0, 6], fx: 0.6, fy: 1.2, ax: 5.0, ay: 1.5, color: 0x3ecfc5, geo: 2 },
	{ weapons: [1, 8], fx: 0.8, fy: 0.7, ax: 3.7, ay: 1.6, color: 0xaef06a, geo: 3 },
	{ weapons: [2, 5], fx: 1.1, fy: 1.4, ax: 4.5, ay: 1.9, color: 0xf2b705, geo: 0 },
	{ weapons: [4, 3], fx: 1.5, fy: 1.2, ax: 3.9, ay: 1.4, color: 0xff7a70, geo: 1 },
	{ weapons: [6, 1], fx: 0.7, fy: 1.0, ax: 3.6, ay: 2.2, color: 0xb8a1ff, geo: 2 },
	{ weapons: [7, 2], fx: 1.2, fy: 0.9, ax: 4.7, ay: 1.5, color: 0xff9d8a, geo: 3 },
	{ weapons: [8, 4], fx: 0.8, fy: 1.3, ax: 3.8, ay: 1.8, color: 0x7dffdf, geo: 0 },
	{ weapons: [5, 7], fx: 1.0, fy: 0.8, ax: 4.9, ay: 1.6, color: 0xff9d5c, geo: 1 },
	{ weapons: [3, 6, 0], fx: 0.9, fy: 1.5, ax: 4.0, ay: 2.0, color: 0xfff2d6, geo: 2 },
	{ weapons: [1, 2, 8], fx: 1.2, fy: 1.1, ax: 4.6, ay: 1.8, color: 0xa24bff, geo: 3 }
];
