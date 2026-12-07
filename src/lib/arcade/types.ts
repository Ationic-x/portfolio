import type * as THREE from 'three';

export type GameState = 'attract' | 'playing' | 'paused' | 'victory' | 'over';

export type EnemyKind =
	| 'dart'
	| 'weaver'
	| 'block'
	| 'ring'
	| 'hunter'
	| 'diver'
	| 'spinner'
	| 'mine'
	| 'gunship'
	| 'ghost'
	| 'reflector'
	| 'kamikaze';

export type BossPhase = 'none' | 'notice' | 'entering' | 'fight' | 'dying';

export interface Enemy {
	group: THREE.Group;
	kind: EnemyKind;
	alive: boolean;
	hp: number;
	colRadius: number;
	pts: number;
	baseX: number;
	baseY: number;
	phase: number; // oscillation phase
	fireT: number; // fire timer
	vx: number;
	vy: number;
	vz: number;
	lifeT: number;
	shield: number; // hits it absorbs before taking damage
	shieldMax: number;
	pulse: number; // shield flash when holding a hit
	shieldRing?: THREE.LineLoop;
}

export interface Laser {
	mesh: THREE.Mesh;
	active: boolean;
	reflected: boolean; // returned by a reflector: now it threatens YOU
}

export interface Bullet {
	group: THREE.Group; // light core + amber aura, very visible
	active: boolean;
	vx: number;
	vy: number;
	vz: number;
}

export interface Explosion {
	mesh: THREE.LineSegments;
	active: boolean;
	t: number;
	dur: number;
}

export interface StarLayer {
	geo: THREE.BufferGeometry;
	factor: number; // speed relative to the world (parallax)
}

export interface Boss {
	group: THREE.Group;
	core: THREE.LineSegments;
	ring: THREE.LineLoop;
	pods: THREE.LineSegments[];
	phase: BossPhase;
	time: number;
	hp: number;
	hpMax: number;
	idx: number; // 1-based: wave / 5
	tier: number; // script variant (0-4 unique, then it grows endlessly)
	weapons: number[]; // patterns of its script
	patternIndex: number; // index within weapons
	pattern: number; // current pattern
	patternT: number;
	stepT: number;
	ang: number;
	ringAngle: number;
	burstCount: number;
	fx: number;
	fy: number;
	ax: number;
	ay: number;
	deathT: number;
	nextAt: number;
}
