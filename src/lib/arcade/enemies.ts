/** Enemy pools: vector templates, one instance pool per kind, shield-ring wiring. */
import * as THREE from 'three';
import type { Enemy, EnemyKind } from './types';

export const POOL_SIZES: Record<EnemyKind, number> = {
	dart: 10,
	weaver: 6,
	block: 4,
	ring: 3,
	hunter: 5,
	diver: 5,
	spinner: 3,
	mine: 5,
	gunship: 3,
	ghost: 4,
	reflector: 3,
	kamikaze: 5
};

/** Flat circle geometry on the xy plane (LineLoop friendly). */
export function circleGeo(r: number): THREE.BufferGeometry {
	const pts: THREE.Vector3[] = [];
	for (let i = 0; i < 48; i++) {
		const a = (i / 48) * Math.PI * 2;
		pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
	}
	return new THREE.BufferGeometry().setFromPoints(pts);
}

const edges = (geo: THREE.BufferGeometry, color: number) =>
	new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color }));

const ringLoop = (r: number, color: number, opacity = 1) =>
	new THREE.LineLoop(circleGeo(r), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));

/** Fresh display model of one enemy kind (pools + bestiary viewer). */
export function buildEnemy(kind: EnemyKind): THREE.Group {
	return BUILDERS[kind]();
}

const BUILDERS: Record<EnemyKind, () => THREE.Group> = {
	dart: () => {
		const group = new THREE.Group();
		group.add(edges(new THREE.OctahedronGeometry(0.62, 0), 0xff6ad5));
		return group;
	},
	weaver: () => {
		const group = new THREE.Group();
		group.add(edges(new THREE.TetrahedronGeometry(0.8, 0), 0xffd166));
		return group;
	},
	block: () => {
		const group = new THREE.Group();
		group.add(edges(new THREE.BoxGeometry(1.25, 1.25, 1.25), 0x8affa0));
		// shield ring: absorbs one hit before taking damage
		group.add(ringLoop(1.05, 0xcfd8e8, 0.4));
		return group;
	},
	ring: () => {
		const group = new THREE.Group();
		const mat = new THREE.LineBasicMaterial({ color: 0xdfe8ff });
		group.add(new THREE.LineLoop(circleGeo(1.5), mat));
		group.add(new THREE.LineLoop(circleGeo(0.85), mat));
		for (let i = 0; i < 4; i++) {
			const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
			const geo = new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0),
				new THREE.Vector3(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0)
			]);
			group.add(new THREE.Line(geo, mat));
		}
		return group;
	},
	hunter: () => {
		const group = new THREE.Group();
		const mesh = edges(new THREE.ConeGeometry(0.34, 1.1, 4), 0xff5a5a);
		mesh.rotation.x = Math.PI / 2;
		group.add(mesh);
		return group;
	},
	diver: () => {
		const gorup = new THREE.Group();
		const object = edges(new THREE.TetrahedronGeometry(0.7, 0), 0xff9d5c);
		object.scale.set(1, 0.5, 1.7);
		gorup.add(object);
		return gorup;
	},
	spinner: () => {
		const group = new THREE.Group();
		const mat = new THREE.LineBasicMaterial({ color: 0xc7a6ff });
		group.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.4, 0)), mat));
		// orbiters placed on their orbit so the model reads well in the bestiary
		const orbiter1 = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.3, 0)), mat);
		orbiter1.position.set(0.95, 0, 0);
		const orbiter2 = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.3, 0)), mat);
		orbiter2.position.set(-0.95, 0, 0);
		group.add(orbiter1);
		group.add(orbiter2);
		return group;
	},
	mine: () => {
		const group = new THREE.Group();
		group.add(edges(new THREE.IcosahedronGeometry(0.42, 0), 0xbfffe8));
		return group;
	},
	gunship: () => {
		const group = new THREE.Group();
		const mat = new THREE.LineBasicMaterial({ color: 0x7fd4ff });
		group.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.9, 0.7, 1.1)), mat));
		const finL = new THREE.BufferGeometry().setFromPoints([
			new THREE.Vector3(-0.9, 0, 0.2),
			new THREE.Vector3(-1.5, 0.55, 0.2),
			new THREE.Vector3(-0.9, 0.55, 0.2)
		]);
		group.add(new THREE.LineSegments(new THREE.EdgesGeometry(finL), mat));
		const finR = new THREE.BufferGeometry().setFromPoints([
			new THREE.Vector3(0.9, 0, 0.2),
			new THREE.Vector3(1.5, 0.55, 0.2),
			new THREE.Vector3(0.9, 0.55, 0.2)
		]);
		group.add(new THREE.LineSegments(new THREE.EdgesGeometry(finR), mat));
		group.add(ringLoop(1.4, 0xcfd8e8, 0.4));
		return group;
	},
	ghost: () => {
		const group = new THREE.Group();
		group.add(
			new THREE.LineSegments(
				new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.6, 0)),
				new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.95 })
			)
		);
		return group;
	},
	reflector: () => {
		const group = new THREE.Group();
		group.add(
			new THREE.LineSegments(
				new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.72, 0.72, 0.28, 6)),
				new THREE.LineBasicMaterial({ color: 0xe8f4ff })
			)
		);
		group.add(ringLoop(1.0, 0xffd166, 0.4));
		return group;
	},
	kamikaze: () => {
		const group = new THREE.Group();
		const object = new THREE.LineSegments(
			new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.55, 0)),
			new THREE.LineBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 1 })
		);
		object.scale.set(0.8, 0.8, 1.5);
		group.add(object);
		return group;
	}
};

/** Player ship: bright fuselage (hittable core), muted wings; materials passed in for per-frame recoloring. */
export function buildPlayer(
	coreMat: THREE.LineBasicMaterial,
	wingMat: THREE.LineBasicMaterial
): { group: THREE.Group; engineGlow: THREE.Mesh } {
	const group = new THREE.Group();
	const bodyMesh = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.ConeGeometry(0.34, 2.1, 4)), coreMat);
	bodyMesh.rotation.x = -Math.PI / 2; // tip towards -Z
	group.add(bodyMesh);
	const tri = (x: number[], y: number[], z: number[]) => {
		const geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.Float32BufferAttribute([...x, ...y, ...z], 3));
		return geo;
	};
	group.add(new THREE.LineSegments(new THREE.EdgesGeometry(tri([0, 0.04, 0.6], [0, 0.04, -0.55], [-1.3, -0.04, 0.3])), wingMat));
	group.add(new THREE.LineSegments(new THREE.EdgesGeometry(tri([0, 0.04, 0.6], [0, 0.04, -0.55], [1.3, -0.04, 0.3])), wingMat));
	group.add(new THREE.LineSegments(new THREE.EdgesGeometry(tri([0, 0.06, 0.55], [0, 0.06, -0.4], [0, 0.55, 0.3])), coreMat));
	const engineGlow = new THREE.Mesh(
		new THREE.SphereGeometry(0.14, 6, 6),
		new THREE.MeshBasicMaterial({ color: 0xffb45e, blending: THREE.AdditiveBlending })
	);
	engineGlow.position.set(0, 0, 1.05);
	group.add(engineGlow);
	return { group: group, engineGlow };
}

/** Creates every pool hidden in the scene; the shield ring is the last child of block/gunship/reflector. */
export function createEnemyPools(
	scene: THREE.Scene
): { pools: Record<EnemyKind, Enemy[]>; all: Enemy[] } {
	const pools = {} as Record<EnemyKind, Enemy[]>;
	(Object.keys(POOL_SIZES) as EnemyKind[]).forEach((kind) => {
		pools[kind] = [];
		for (let i = 0; i < POOL_SIZES[kind]; i++) {
			const group = BUILDERS[kind]();
			group.visible = false;
			scene.add(group);
			pools[kind].push({
				group,
				kind,
				alive: false,
				hp: 1,
				colRadius: 0.6,
				pts: 100,
				vz: 20,
				baseX: 0,
				baseY: 0,
				phase: 0,
				fireT: 1,
				vx: 0,
				vy: 0,
				lifeT: 0,
				shield: 0,
				shieldMax: 0,
				pulse: 0
			});
		}
	});
	const all = Object.values(pools).flat();
	for (const e of all) {
		if (e.kind === 'block' || e.kind === 'gunship' || e.kind === 'reflector') {
			e.shieldRing = e.group.children[e.group.children.length - 1] as THREE.LineLoop;
		}
	}
	return { pools, all };
}

export interface Debris {
	group: THREE.Group;
	mat: THREE.LineBasicMaterial;
	t: number;
	active: boolean;
}

const DEBRIS_PER_KIND = 2;
const DEBRIS_DUR = 0.4;

export function createDebrisPools(scene: THREE.Scene): Record<EnemyKind, Debris[]> {
	const out = {} as Record<EnemyKind, Debris[]>;
	(Object.keys(BUILDERS) as EnemyKind[]).forEach((kind) => {
		out[kind] = [];
		for (let i = 0; i < DEBRIS_PER_KIND; i++) {
			const group = BUILDERS[kind]();
			const mat = new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 1 });
			group.traverse((o) => {
				const line = o as THREE.Line;
				if (line.material) {
					(line.material as THREE.Material).dispose();
					line.material = mat;
				}
			});
			group.visible = false;
			scene.add(group);
			out[kind].push({ group, mat, t: 0, active: false });
		}
	});
	return out;
}

/** Places one wreck where the enemy died; false when the pool is exhausted. */
export function spawnDebris(
	pools: Record<EnemyKind, Debris[]>,
	kind: EnemyKind,
	position: THREE.Vector3,
	rotation: THREE.Euler
): boolean {
	const debris = pools[kind].find((x) => !x.active);
	if (!debris) return false;
	debris.active = true;
	debris.t = 0;
	debris.group.visible = true;
	debris.group.position.copy(position);
	debris.group.rotation.copy(rotation);
	return true;
}

export function animateDebris(pools: Record<EnemyKind, Debris[]>, dt: number): void {
	for (const kind in pools) {
		for (const debris of pools[kind as EnemyKind]) {
			if (!debris.active) continue;
			debris.t += dt;
			const p = debris.t / DEBRIS_DUR;
			if (p >= 1) {
				debris.active = false;
				debris.group.visible = false;
				continue;
			}
			debris.group.scale.setScalar(1 + p * 1.6);
			debris.mat.opacity = 1 - p;
		}
	}
}
