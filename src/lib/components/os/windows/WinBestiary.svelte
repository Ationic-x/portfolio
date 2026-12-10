<script lang="ts">
	// at-arcade bestiary: 33 ships (player, 12 enemies, 20 bosses) sharing one
	// WebGL canvas via scissor viewports; the arrows cycle each visor's demo modes.
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { projects } from '#lib/data/projects';
	import ProjectBody from './ProjectBody.svelte';
	import ProjectHeader from './ProjectHeader.svelte';
	import ReadingColumn from './ReadingColumn.svelte';
	import ShotViewer from './ShotViewer.svelte';
	import { buildEnemy, buildPlayer } from '#lib/arcade/enemies';
	import { LIM_X, LIM_Y_MAX, LIM_Y_MIN } from '#lib/arcade/config';
	import { BOSS_GEOS, buildBossModel, SCRIPTS } from '#lib/arcade/bosses';
	import { firePatternStep, type PatternState } from '#lib/arcade/patterns';
	import { clamp, circleGeo } from '#lib/arcade/utils';
	import type { EnemyKind } from '#lib/arcade/types';

	const strings = $derived(ui[i18n.lang]);
	const atArcade = $derived(projects[i18n.lang].find((project) => project.slug === 'at-arcade'));

	let shot = $state<number | null>(null);
	let shotOpener: HTMLElement | undefined;

	// the thumbnail that opened the viewer takes the focus back
	function closeShot() {
		shot = null;
		shotOpener?.focus({ preventScroll: true });
	}

	const KINDS: EnemyKind[] = [
		'dart',
		'weaver',
		'block',
		'ring',
		'hunter',
		'diver',
		'spinner',
		'mine',
		'gunship',
		'ghost',
		'reflector',
		'kamikaze'
	];

	type DemoMode =
		| 'ship'
		| 'destroy'
		| 'shield'
		| 'nuclei'
		| 'phase'
		| 'detonate'
		| 'reflect'
		| 'pattern'
		| 'w0'
		| 'w1'
		| 'w2'
		| 'w3'
		| 'w4'
		| 'w5'
		| 'w6'
		| 'w7'
		| 'w8';

	// catalog order: the player first, then enemies; bosses in their own section
	const ENTRIES: ('player' | EnemyKind)[] = ['player', ...KINDS];

	// demo modes per entry; bosses get one mode per weapon of their script
	const DEMOS: Partial<Record<EnemyKind, DemoMode[]>> = {
		block: ['ship', 'shield', 'destroy'],
		spinner: ['ship', 'nuclei', 'destroy'],
		ghost: ['ship', 'phase', 'destroy'],
		mine: ['ship', 'detonate', 'destroy'],
		gunship: ['ship', 'pattern', 'shield', 'destroy'],
		reflector: ['ship', 'reflect', 'destroy']
	};
	const modesOf = (i: number): DemoMode[] => {
		const kind = ENTRIES[i];
		if (kind === 'player') return ['ship', 'shield', 'destroy'];
		if (kind) return DEMOS[kind] ?? ['ship', 'destroy'];
		const script = SCRIPTS[i - ENTRIES.length];
		return ['ship', ...script.weapons.map((w) => `w${w}` as DemoMode), 'destroy'];
	};

	const modeLabel = (m: DemoMode): string =>
		m === 'ship' ? strings.bestiary.mShip
		: m === 'destroy' ? strings.bestiary.mDestroy
		: m === 'shield' ? strings.bestiary.mShield
		: m === 'nuclei' ? strings.bestiary.mNuclei
		: m === 'phase' ? strings.bestiary.mPhase
		: m === 'detonate' ? strings.bestiary.mDetonate
		: m === 'reflect' ? strings.bestiary.mReflect
		: m === 'pattern' ? strings.bestiary.mPattern
		: m[0] === 'w' ? strings.bestiary['w' + m[1]] // the weapon vocabulary
		: strings.bestiary.mPattern;

	// base model scales (the boss is huge: its ships shrunk)
	const SHIP_SCALE = 1.15;
	const BOSS_SCALE = 0.36;
	const WING_MUTED = new THREE.Color(0x585f66); // desaturation target

	let catalogEl: HTMLDivElement;
	let canvasEl: HTMLCanvasElement | undefined;
	let viewers: HTMLDivElement[] = [];

	interface Vitor {
		scene: THREE.Scene;
		model: THREE.Group;
		/** death wreck: a clone of the model in explosion yellow */
		wreck: THREE.Group;
		wreckMat: THREE.LineBasicMaterial;
		baseScale: number;
		expT: number;
		bullets: { group: THREE.Group; vx: number; vy: number; vz: number }[];
		isBoss: boolean;
		kind: 'player' | EnemyKind | 'boss';
		scriptIdx: number; // -1 for enemies
		modes: DemoMode[];
		modeIdx: number;
		demoT: number;
		fireT: number;
		wepT: number;
		wepIdx: number;
		ang: number;
		rotX: number;
		rotY: number;
		dragging: boolean;
		lastX: number;
		lastY: number;
		shieldRing?: THREE.LineLoop;
	/** boss weapon map (the w0..w8 demos); the player and plain enemies have none */
	pattern?: PatternStage;
		demoLater?: THREE.Mesh;
		// player only: the shield demo recolors the ship live
		coreMat?: THREE.LineBasicMaterial;
		wingMat?: THREE.LineBasicMaterial;
		engineGlow?: THREE.Mesh;
	}

	let renderer: THREE.WebGLRenderer;
	let camera: THREE.PerspectiveCamera;
	let patternCamera: THREE.OrthographicCamera;
	let rippleGeo: THREE.BufferGeometry;
	let dot: THREE.Texture;
	let viewers3d: Vitor[] = [];
	let raf = 0;
	let last = 0;
	let reloj = 0; // bestiary clock (s)

	// reactive mode index per viewer (drives the captions)
	let modes = $state<number[]>(new Array(ENTRIES.length + SCRIPTS.length).fill(0));

	function onViewerDown(i: number, event: PointerEvent) {
		// the arrows live inside the box: capturing here would swallow
		// their click, so let their pointerdown through untouched
		if ((event.target as HTMLElement).closest('.nav-arrow')) return;
		const viewer = viewers3d[i];
		viewer.dragging = true;
		viewer.lastX = event.clientX;
		viewer.lastY = event.clientY;
		try {
			viewers[i].setPointerCapture(event.pointerId);
		} catch {
			// no capture: local listeners are enough
		}
	}

	function onViewerMove(i: number, event: PointerEvent) {
		const viewer = viewers3d[i];
		if (!viewer.dragging) return;
		viewer.rotY += (event.clientX - viewer.lastX) * 0.009;
		viewer.rotX = Math.max(-1.2, Math.min(1.2, viewer.rotX + (event.clientY - viewer.lastY) * 0.009));
		viewer.lastX = event.clientX;
		viewer.lastY = event.clientY;
	}

	function onViewerUp(i: number) {
		viewers3d[i].dragging = false;
	}

	function cycleMode(i: number, dir: number) {
		const viewer = viewers3d[i];
		viewer.modeIdx = (viewer.modeIdx + dir + viewer.modes.length) % viewer.modes.length;
		modes[i] = viewer.modeIdx;
		// fresh stage: the previous demo must leave nothing behind
		resetViewer(viewer);
		const m = viewer.modes[viewer.modeIdx];
		if (m === 'pattern' || m === 'detonate') ensureBullets(i);
	}

	/** Clears every leftover of the previous demo and rewinds its timers. */
	function resetViewer(viewer: Vitor) {
		viewer.model.visible = true;
		viewer.model.position.set(0, 0, 0);
		viewer.model.scale.setScalar(viewer.baseScale);
		viewer.wreck.visible = false;
		viewer.wreck.scale.setScalar(viewer.baseScale);
		viewer.wreckMat.opacity = 1;
		if (viewer.kind === 'spinner') {
			// the nuclei demo hides orbiters: bring the pair back
			viewer.model.children[1].visible = true;
			viewer.model.children[2].visible = true;
		}
		if (viewer.kind === 'ghost' || viewer.kind === 'kamikaze') {
			// their demos drive the material opacity: restore it
			((viewer.model.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity =
				1;
		}
		if (viewer.shieldRing) {
			(viewer.shieldRing.material as THREE.LineBasicMaterial).opacity = 0.4;
			viewer.shieldRing.scale.setScalar(1);
		}
		if (viewer.kind === 'player' && viewer.coreMat && viewer.wingMat) {
			viewer.coreMat.color.setHex(0x39ff14);
			viewer.wingMat.color.setHex(0x39ff14).lerp(WING_MUTED, 0.75).multiplyScalar(0.6);
		}
		if (viewer.demoLater) {
			viewer.demoLater.visible = false;
			viewer.demoLater.scale.setScalar(1);
		}
		viewer.bullets.forEach((b) => (b.group.visible = false));
		viewer.expT = 0;
		viewer.demoT = 0;
		viewer.wepT = 2.4;
		viewer.wepIdx = 0;
		viewer.fireT = 0.35;
		viewer.ang = 0;
		if (viewer.pattern) resetPattern(viewer.pattern);
	}

	// per-mode demos

	function ensureBullets(i: number) {
		const viewer = viewers3d[i];
		if (viewer.bullets.length) return;
		const coreGeo = new THREE.SphereGeometry(0.07, 6, 6);
		const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
		const auraGeo = new THREE.SphereGeometry(0.16, 6, 6);
		const auraMat = new THREE.MeshBasicMaterial({
			color: 0xff8a2a,
			transparent: true,
			opacity: 0.35,
			blending: THREE.AdditiveBlending,
			depthWrite: false
		});
		for (let k = 0; k < 24; k++) {
			const group = new THREE.Group();
			group.visible = false;
			group.add(new THREE.Mesh(coreGeo, coreMat), new THREE.Mesh(auraGeo, auraMat));
			viewer.scene.add(group);
			viewer.bullets.push({ group, vx: 0, vy: 0, vz: 0 });
		}
	}

	/** divides the pattern coordinates into bullet velocities (tune to taste) */
	const aimScale = 6;

	function fireViewerBullet(viewer: Vitor, vx: number, vy: number, vz: number) {
		const b = viewer.bullets.find((bullet) => !bullet.group.visible);
		if (!b) return;
		b.group.visible = true;
		b.group.position.set(0, 0, 0);
		b.group.scale.setScalar(1);
		b.vx = vx;
		b.vy = vy;
		b.vz = vz;
	}

	/** Lazily creates the demo laser (reflect demo only): the bolt between viewer and mirror. */
	function ensureDemoLater(viewer: Vitor) {
		if (viewer.demoLater) return;
		const mesh = new THREE.Mesh(
			new THREE.BoxGeometry(0.07, 0.07, 0.6),
			new THREE.MeshBasicMaterial({
				color: 0x7df9ff,
				transparent: true,
				opacity: 0.95,
				blending: THREE.AdditiveBlending
			})
		);
		mesh.visible = false;
		viewer.scene.add(mesh);
		viewer.demoLater = mesh;
	}

	// boss weapon maps (the w0..w8 demos)
	// Flat diagram: the frame is the action zone, the boss hangs above it and every
	// shot falls to where it crosses the ship plane, leaving a fading mark (patterns.ts).
	const ZONE_SHIFT = -2.6; // lifts the frame off the caption at the bottom
	const SHIP_Y = (LIM_Y_MAX + LIM_Y_MIN) / 2; // the demo ship waits at the zone's centre
	const BOSS_Y = 4.2;
	const BOSS_DISTANCE = 36; // fight distance: flight time = distance / shot speed
	const MAP_SCALE = 0.3; // the boss model shrunk to fit above the zone
	const TRACE_LIFE = 1.6;
	const RIPPLE_LIFE = 0.5;
	const MAX_MARKS = 160;

	interface Crossing {
		x: number; // crossing point, already shifted into the map
		y: number;
		fromX: number; // where the boss stood when it fired
		fromY: number;
		age: number;
		flight: number; // seconds from the boss to the plane
	}

	interface Trace {
		x: number;
		y: number;
		age: number;
	}

	interface Ripple {
		ring: THREE.LineLoop;
		material: THREE.LineBasicMaterial;
		age: number;
		on: boolean;
	}

	interface PatternStage {
		scene: THREE.Scene;
		boss: THREE.Group;
		spin: number;
		state: PatternState;
		fireT: number;
		color: THREE.Color;
		shots: Crossing[];
		traces: Trace[];
		ripples: Ripple[];
		shotGeometry: THREE.BufferGeometry;
		traceGeometry: THREE.BufferGeometry;
		shotMaterial: THREE.PointsMaterial;
		traceMaterial: THREE.PointsMaterial;
	}

	/** Soft round sprite: map dots keep one on-screen size (no sizeAttenuation). */
	function makeDotTexture(): THREE.Texture {
		const size = 64;
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = size;
		const context = canvas.getContext('2d')!;
		const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
		gradient.addColorStop(0, 'rgba(255,255,255,1)');
		gradient.addColorStop(0.45, 'rgba(255,255,255,0.85)');
		gradient.addColorStop(1, 'rgba(255,255,255,0)');
		context.fillStyle = gradient;
		context.fillRect(0, 0, size, size);
		return new THREE.CanvasTexture(canvas);
	}

	/** A pool of up to MAX_MARKS dots; the fading ones darken to nothing (additive). */
	function makeMarks(color: number, size: number, fading: boolean) {
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_MARKS * 3), 3));
		if (fading) geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_MARKS * 3), 3));
		geometry.setDrawRange(0, 0);
		const material = new THREE.PointsMaterial({
			size,
			map: dot,
			color,
			transparent: true,
			depthWrite: false,
			sizeAttenuation: false,
			vertexColors: fading,
			blending: fading ? THREE.AdditiveBlending : THREE.NormalBlending
		});
		const points = new THREE.Points(geometry, material);
		points.frustumCulled = false; // the pool's bounds say nothing about the live dots
		return { points, geometry, material };
	}

	function buildPatternStage(scriptIndex: number): PatternStage {
		const scene = new THREE.Scene();
		const left = -LIM_X;
		const right = LIM_X;
		const bottom = LIM_Y_MIN + ZONE_SHIFT;
		const top = LIM_Y_MAX + ZONE_SHIFT;
		const line = (points: number[][], color: number, opacity = 1) =>
			new THREE.Line(
				new THREE.BufferGeometry().setFromPoints(
					points.map(([x, y]) => new THREE.Vector3(x, y, 0))
				),
				new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })
			);
		scene.add(
			line(
				[
					[left, bottom],
					[right, bottom],
					[right, top],
					[left, top],
					[left, bottom]
				],
				0x2f7f8f,
				0.8
			)
		);
		// brighter corners: the eye reads the zone at a glance
		const tick = 0.7;
		for (const [x, y, sx, sy] of [
			[left, bottom, 1, 1],
			[right, bottom, -1, 1],
			[right, top, -1, -1],
			[left, top, 1, -1]
		]) {
			scene.add(
				line(
					[
						[x + sx * tick, y],
						[x, y],
						[x, y + sy * tick]
					],
					0x9fe8ff,
					0.75
				)
			);
		}
		const ship = line(
			[
				[0, 0.44],
				[-0.36, -0.3],
				[0, -0.1],
				[0.36, -0.3],
				[0, 0.44]
			],
			0x39ff14
		);
		ship.position.y = SHIP_Y + ZONE_SHIFT;
		scene.add(ship);

		const boss = buildBossModel(scriptIndex);
		boss.scale.setScalar(MAP_SCALE);
		boss.position.set(0, BOSS_Y, 0);
		scene.add(boss);

		// the boss's own color, lifted towards white so the marks read on small boxes
		const color = new THREE.Color(SCRIPTS[scriptIndex].color).lerp(new THREE.Color(0xffffff), 0.3);
		const ripples: Ripple[] = [];
		for (let k = 0; k < 48; k++) {
			const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0 });
			const ring = new THREE.LineLoop(rippleGeo, material);
			ring.visible = false;
			scene.add(ring);
			ripples.push({ ring, material, age: 0, on: false });
		}
		const falling = makeMarks(0xffe3a3, 9, false);
		const marks = makeMarks(0xffffff, 8, true);
		scene.add(marks.points, falling.points);
		return {
			scene,
			boss,
			spin: 0,
			state: { ang: 0, ringAngle: 0, burstCount: 0, time: 0 },
			fireT: 0,
			color,
			shots: [],
			traces: [],
			ripples,
			shotGeometry: falling.geometry,
			traceGeometry: marks.geometry,
			shotMaterial: falling.material,
			traceMaterial: marks.material
		};
	}

	/** The fight's spinBoss on the map's small model. */
	function spinBossModel(stage: PatternStage, deltaTime: number, idx: number) {
		const [core, ring, ...pods] = stage.boss.children;
		core.rotation.y += deltaTime * (0.8 + idx * 0.15);
		core.rotation.x += deltaTime * 0.5;
		stage.spin += deltaTime * 1.4;
		ring.rotation.z = stage.spin;
		ring.rotation.x = Math.sin(stage.spin * 0.6) * 0.35;
		pods.forEach((pod, i) => {
			pod.position.set(
				Math.sin(stage.spin * 0.8 + (i * Math.PI) / 2) * 3.4,
				Math.cos(stage.spin * 0.8 + (i * Math.PI) / 2) * 1.4,
				0
			);
		});
	}

	function resetPattern(stage: PatternStage) {
		stage.shots.length = 0;
		stage.traces.length = 0;
		for (const ripple of stage.ripples) {
			ripple.on = false;
			ripple.ring.visible = false;
		}
		Object.assign(stage.state, { ang: 0, ringAngle: 0, burstCount: 0, time: 0 });
		stage.fireT = 0.45; // a beat on the empty map before the first shot
		stage.shotGeometry.setDrawRange(0, 0);
		stage.traceGeometry.setDrawRange(0, 0);
	}

	function disposePattern(stage: PatternStage) {
		stage.scene.traverse((object) => {
			const part = object as THREE.Line;
			// the core silhouette is shared with the 3D boss viewers
			if (part.geometry && !BOSS_GEOS.includes(part.geometry as THREE.EdgesGeometry))
				part.geometry.dispose();
			(part.material as THREE.Material | undefined)?.dispose();
		});
	}

	/** One frame of a weapon map: fire on the game's rhythm, land, fade. */
	function runPattern(viewer: Vitor, weapon: number, deltaTime: number) {
		const stage = viewer.pattern!;
		const script = SCRIPTS[viewer.scriptIdx];
		const state = stage.state;
		state.time += deltaTime;
		// the boss dances as in the fight, only shrunk with its model
		stage.boss.position.set(
			Math.sin(state.time * script.fx) * script.ax * MAP_SCALE,
			BOSS_Y + Math.sin(state.time * script.fy + 1) * script.ay * MAP_SCALE,
			0
		);
		spinBossModel(stage, deltaTime, viewer.scriptIdx);

		stage.fireT -= deltaTime;
		if (stage.fireT <= 0) {
			const { shots, stepT } = firePatternStep(weapon, state, {
				idx: viewer.scriptIdx + 1,
				tier: 0,
				shipX: 0,
				shipY: SHIP_Y,
				clock: state.time,
				haste: 1
			});
			for (const shot of shots) {
				if (stage.shots.length >= MAX_MARKS) break;
				stage.shots.push({
					x: clamp(shot.cx, -LIM_X, LIM_X),
					y: clamp(shot.cy, LIM_Y_MIN, LIM_Y_MAX) + ZONE_SHIFT,
					fromX: stage.boss.position.x,
					fromY: stage.boss.position.y,
					age: 0,
					flight: Math.max(0.3, BOSS_DISTANCE / shot.vz) // fireBulletAt's own floor
				});
			}
			stage.fireT = stepT;
		}

		for (let k = stage.shots.length - 1; k >= 0; k--) {
			const shot = stage.shots[k];
			shot.age += deltaTime;
			if (shot.age < shot.flight) continue;
			stage.shots.splice(k, 1);
			if (stage.traces.length >= MAX_MARKS) stage.traces.shift();
			stage.traces.push({ x: shot.x, y: shot.y, age: 0 });
			const ripple = stage.ripples.find((candidate) => !candidate.on);
			if (ripple) {
				ripple.on = true;
				ripple.age = 0;
				ripple.ring.visible = true;
				ripple.ring.position.set(shot.x, shot.y, 0);
			}
		}
		for (let k = stage.traces.length - 1; k >= 0; k--) {
			stage.traces[k].age += deltaTime;
			if (stage.traces[k].age >= TRACE_LIFE) stage.traces.splice(k, 1);
		}
		for (const ripple of stage.ripples) {
			if (!ripple.on) continue;
			ripple.age += deltaTime;
			if (ripple.age >= RIPPLE_LIFE) {
				ripple.on = false;
				ripple.ring.visible = false;
				continue;
			}
			const progress = ripple.age / RIPPLE_LIFE;
			ripple.ring.scale.setScalar(0.14 + progress * 0.5);
			ripple.material.opacity = (1 - progress) * 0.9;
		}

		const shotPos = stage.shotGeometry.getAttribute('position') as THREE.BufferAttribute;
		stage.shots.forEach((shot, k) => {
			const progress = shot.age / shot.flight;
			shotPos.setXYZ(
				k,
				shot.fromX + (shot.x - shot.fromX) * progress,
				shot.fromY + (shot.y - shot.fromY) * progress,
				0
			);
		});
		shotPos.needsUpdate = true;
		stage.shotGeometry.setDrawRange(0, stage.shots.length);
		const tracePos = stage.traceGeometry.getAttribute('position') as THREE.BufferAttribute;
		const traceColor = stage.traceGeometry.getAttribute('color') as THREE.BufferAttribute;
		stage.traces.forEach((trace, k) => {
			const fade = (1 - trace.age / TRACE_LIFE) ** 1.5;
			tracePos.setXYZ(k, trace.x, trace.y, 0);
			traceColor.setXYZ(k, stage.color.r * fade, stage.color.g * fade, stage.color.b * fade);
		});
		tracePos.needsUpdate = true;
		traceColor.needsUpdate = true;
		stage.traceGeometry.setDrawRange(0, stage.traces.length);
	}

	function moveDemoBullets(viewer: Vitor, deltaTime: number) {
		for (const b of viewer.bullets) {
			if (!b.group.visible) continue;
			b.group.position.x += b.vx * deltaTime;
			b.group.position.y += b.vy * deltaTime;
			b.group.position.z += b.vz * deltaTime;
			const p = b.group.position;
			// the closer to the viewer, the bigger: approaching-shot feel
			b.group.scale.setScalar(1 + Math.max(0, p.z) * 0.3);
			if (p.z > 2.6 || Math.abs(p.x) > 2.6 || Math.abs(p.y) > 2) b.group.visible = false;
		}
	}

	/** Per-viewer update: runs the animation of its current demo mode. */
	function updateViewer(viewer: Vitor, i: number, deltaTime: number) {
		const mode = viewer.modes[viewer.modeIdx];
		if (mode === 'destroy') {
			// bursts into its own yellow wireframe in the death pose, then respawns
			viewer.wreck.rotation.set(viewer.rotX, viewer.rotY, 0);
			viewer.expT = (viewer.expT + deltaTime) % 1.1;
			const progress = viewer.expT / 1.1;
			if (progress < 0.72) {
				viewer.model.visible = false;
				viewer.wreck.visible = true;
				viewer.wreck.scale.setScalar(viewer.baseScale * (0.6 + (progress / 0.72) * 1.6));
				viewer.wreckMat.opacity = 1 - progress / 0.72;
			} else {
				// short respawn beat to the loop read at explode to back
				viewer.model.visible = true;
				viewer.wreck.visible = false;
			}
			return;
		}
		if (mode === 'pattern') {
			// gunship: three-bullet fan at a dummy target
			viewer.fireT -= deltaTime;
			if (viewer.fireT <= 0) {
				for (let k = 0; k < 3; k++) {
					const cx = (k - 1) * 0.45;
					fireViewerBullet(viewer, cx / aimScale, -0.35 / aimScale, 3.4);
				}
				viewer.fireT = 0.9;
			}
			moveDemoBullets(viewer, deltaTime);
			return;
		}
		if (mode[0] === 'w') {
			runPattern(viewer, Number(mode[1]), deltaTime);
			return;
		}
		if (mode === 'shield') {
			// the player has no ring: the fuselage color is the shield gauge
			if (viewer.kind === 'player' && viewer.coreMat && viewer.wingMat) {
				viewer.demoT = (viewer.demoT + deltaTime) % 3.9;
				const step = Math.floor(viewer.demoT / 1.3); // 0, 1, 2
				const into = viewer.demoT % 1.3;
				const colors = [0x39ff14, 0xffd166, 0xff3b30];
				const blink = into < 0.6 && Math.floor(into / 0.15) % 2 === 0;
				const color = blink ? colors[(step + 1) % 3] : colors[step];
				viewer.coreMat.color.setHex(color);
				viewer.wingMat.color.setHex(color).lerp(WING_MUTED, 0.75).multiplyScalar(0.6);
				return;
			}
			// shield lost in phases: calm, hit, flash, gone, regenerate
			viewer.demoT = (viewer.demoT + deltaTime) % 2.6;
			const progress = viewer.demoT / 2.6;
			const ring = viewer.shieldRing;
			if (ring) {
				const mat = ring.material as THREE.LineBasicMaterial;
				if (progress < 0.25) {
					mat.opacity = 0.4;
					ring.scale.setScalar(1);
				} else if (progress < 0.38) {
					// faking the hit: flash and swell
					const fraction = (progress - 0.25) / 0.13;
					mat.opacity = 0.4 + fraction * 0.6;
					ring.scale.setScalar(1 + fraction * 0.18);
				} else if (progress < 0.42) {
					// break point: one bright last frame, then gone
					mat.opacity = 1;
					ring.scale.setScalar(1.2);
				} else if (progress < 0.85) {
					mat.opacity = 0; // bare ship
				} else {
					// regenerate
					mat.opacity = ((progress - 0.85) / 0.15) * 0.4;
					ring.scale.setScalar(1);
				}
			}
			return;
		}
		if (mode === 'nuclei') {
			// spinner: the pair keeps orbiting while nuclei drop 3, 2, 1, 3
			viewer.demoT = (viewer.demoT + deltaTime) % 4.8;
			const stage = Math.floor(viewer.demoT / 1.6) % 3;
			viewer.model.children[2].visible = stage < 1;
			viewer.model.children[1].visible = stage < 2;
			const a1 = viewer.demoT * 2.6;
			(viewer.model.children[1] as THREE.LineSegments).position.set(
				Math.cos(a1) * 0.95,
				Math.sin(a1) * 0.95,
				0
			);
			(viewer.model.children[2] as THREE.LineSegments).position.set(
				Math.cos(a1 + Math.PI) * 0.95,
				Math.sin(a1 + Math.PI) * 0.95,
				0
			);
			return;
		}
		if (mode === 'phase') {
			((viewer.model.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity =
				0.08 + Math.abs(Math.sin(viewer.demoT * 1.6)) * 0.9;
			return;
		}
		if (mode === 'detonate') {
			// mine: pulses until it bursts, dropping its shrapnel ring as you
			const before = viewer.demoT;
			viewer.demoT = (viewer.demoT + deltaTime) % 1.3;
			const progress = viewer.demoT / 1.3;
			// burst moment (crossing progress = 0.7): the shrapnel ring flies out
			if (before % 1.3 < 0.91 && viewer.demoT % 1.3 >= 0.91) {
				for (let k = 0; k < 6; k++) {
					const angle = (k / 6) * Math.PI * 2 + 0.3;
					fireViewerBullet(viewer, (Math.cos(angle) * 1.3) / aimScale, (Math.sin(angle) * 0.98) / aimScale, 3.4);
				}
			}
			if (progress < 0.7) {
				viewer.model.scale.setScalar(SHIP_SCALE * (1 + progress));
				viewer.wreck.visible = false;
			} else {
				viewer.wreck.rotation.set(viewer.rotX, viewer.rotY, 0);
				viewer.model.visible = false;
				viewer.wreck.visible = true;
				const fade = (progress - 0.7) / 0.3;
				viewer.wreck.scale.setScalar(SHIP_SCALE * (1 + fade * 1.6));
				viewer.wreckMat.opacity = 1 - fade;
			}
			moveDemoBullets(viewer, deltaTime);
			return;
		}
		if (mode === 'reflect') {
			// your laser recedes into the mirror; the red reflection comes
			// back growing, scene-level line, model rotation never breaks it
			ensureDemoLater(viewer);
			viewer.demoT = (viewer.demoT + deltaTime) % 1.7;
			const progress = viewer.demoT / 1.7;
			const later = viewer.demoLater!;
			later.visible = true;
			if (progress < 0.45) {
				(later.material as THREE.MeshBasicMaterial).color.setHex(0x7df9ff);
				later.position.set(0, 0.15, 2.2 * (1 - progress / 0.45));
				later.scale.setScalar(1.3 - (progress / 0.45) * 0.5);
			} else {
				(later.material as THREE.MeshBasicMaterial).color.setHex(0xff5a5a);
				const q = (progress - 0.45) / 0.55;
				later.position.set(0, 0.15, q * 2.4);
				later.scale.setScalar(0.8 + q * 0.9);
			}
			return;
		}
		// 'ship': intrinsic animations per kind (the ghost stays solid here;
		// everything belongs to the phase demo only)
		if (viewer.kind === 'player') {
			if (viewer.engineGlow) viewer.engineGlow.scale.setScalar(0.85 + Math.sin(reloj * 21) * 0.2);
		} else if (viewer.kind === 'kamikaze') {
			((viewer.model.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity =
				0.55 + Math.sin(reloj * 12) * 0.45;
			viewer.model.scale.setScalar(SHIP_SCALE * (1 + Math.sin(reloj * 12) * 0.1));
		} else if (viewer.kind === 'spinner') {
			const a1 = reloj * 2.6;
			(viewer.model.children[1] as THREE.LineSegments).position.set(
				Math.cos(a1) * 0.95,
				Math.sin(a1) * 0.95,
				0
			);
			(viewer.model.children[2] as THREE.LineSegments).position.set(
				Math.cos(a1 + Math.PI) * 0.95,
				Math.sin(a1 + Math.PI) * 0.95,
				0
			);
		} else if (viewer.kind === 'mine') {
			viewer.model.scale.setScalar(SHIP_SCALE * (1 + Math.sin(reloj * 6) * 0.15));
		}
		if (viewer.isBoss) {
			viewer.model.children[1].rotation.z += deltaTime * 1.2;
			viewer.model.children[2].position.set(Math.sin(reloj * 0.8) * 1.2, Math.cos(reloj * 0.8) * 0.5, 0);
			viewer.model.children[3].position.set(
				-Math.sin(reloj * 0.8) * 1.2,
				-Math.cos(reloj * 0.8) * 0.5,
				0
			);
		}
	}

	onMount(() => {
		renderer = new THREE.WebGLRenderer({ canvas: canvasEl!, antialias: true, alpha: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
		renderer.setClearColor(0x000000, 0); // transparent: each box paints its own backdrop
		camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 50);
		camera.position.set(0, 0.5, 3.4);
		camera.lookAt(0, 0, 0);
		// the weapon maps are flat diagrams fitted to the 4:3 box
		patternCamera = new THREE.OrthographicCamera(-8.6, 8.6, 6.45, -6.45, 0.1, 20);
		patternCamera.position.z = 10;
		rippleGeo = circleGeo(1);
		dot = makeDotTexture();

		// one tiny scene per entry: model + death wreck (clone in explosion yellow)
		const buildWreck = (model: THREE.Group) => {
			const wreckMat = new THREE.LineBasicMaterial({
				color: 0xffd166,
				transparent: true,
				opacity: 1
			});
			const wreck = model.clone(true);
			wreck.traverse((o) => {
				const line = o as THREE.Line;
				if (line.material) line.material = wreckMat;
			});
			wreck.visible = false;
			return { wreck, wreckMat };
		};

		// index 0: the player's ship, same geometry the game flies
		{
			const scene = new THREE.Scene();
			const coreMat = new THREE.LineBasicMaterial({ color: 0x39ff14 });
			const wingMat = new THREE.LineBasicMaterial({ color: 0x1f7a10 });
			const built = buildPlayer(coreMat, wingMat);
			built.group.scale.setScalar(SHIP_SCALE);
			scene.add(built.group);
			const { wreck, wreckMat } = buildWreck(built.group);
			scene.add(wreck);
			viewers3d.push({
				scene,
				model: built.group,
				wreck,
				wreckMat,
				baseScale: SHIP_SCALE,
				expT: 0,
				demoT: 0,
				bullets: [],
				isBoss: false,
				kind: 'player',
				scriptIdx: -1,
				modes: modesOf(0),
				modeIdx: 0,
				fireT: 0,
				wepT: 0,
				wepIdx: 0,
				ang: 0,
				rotX: 0.15,
				rotY: 0.55,
				dragging: false,
				lastX: 0,
				lastY: 0,
				coreMat,
				wingMat,
				engineGlow: built.engineGlow
			});
		}
		KINDS.forEach((kind, i) => {
			const scene = new THREE.Scene();
			const model = buildEnemy(kind);
			model.scale.setScalar(SHIP_SCALE);
			scene.add(model);
			const { wreck, wreckMat } = buildWreck(model);
			scene.add(wreck);
			const viewer: Vitor = {
				scene,
				model,
				wreck,
				wreckMat,
				baseScale: SHIP_SCALE,
				expT: 0,
				demoT: 0,
				bullets: [],
				isBoss: false,
				kind,
				scriptIdx: -1,
				// catalog position i + 1 (player owns 0): modes use the same index
				// the markup and arrows use
				modes: modesOf(i + 1),
				modeIdx: 0,
				fireT: 0,
				wepT: 0,
				wepIdx: 0,
				ang: 0,
				rotX: 0.15,
				rotY: 0.55 + i * 0.35, // staggered so they do not all face the same way
				dragging: false,
				lastX: 0,
				lastY: 0
			};
			// the shield demo needs the ring: builders add it last
			if (kind === 'block' || kind === 'gunship' || kind === 'reflector') {
				viewer.shieldRing = model.children[model.children.length - 1] as THREE.LineLoop;
			}
			viewers3d.push(viewer);
		});
		SCRIPTS.forEach((script, i) => {
			const scene = new THREE.Scene();
			const model = buildBossModel(i);
			model.scale.setScalar(BOSS_SCALE); // the boss is huge: shrink to fit the box
			scene.add(model);
			const { wreck, wreckMat } = buildWreck(model);
			scene.add(wreck);
			const bossViewer: Vitor = {
				scene,
				model,
				wreck,
				wreckMat,
				baseScale: BOSS_SCALE,
				expT: 0,
				demoT: 0,
				bullets: [],
				isBoss: true,
				kind: 'boss',
				scriptIdx: i,
				modes: modesOf(ENTRIES.length + i),
				modeIdx: 0,
				fireT: 0,
				wepT: 0,
				wepIdx: 0,
				ang: 0,
				rotX: 0.15,
				rotY: 0.55 + (ENTRIES.length + i) * 0.35,
				dragging: false,
				lastX: 0,
				lastY: 0
			};
			bossViewer.pattern = buildPatternStage(i);
			viewers3d.push(bossViewer);
		});

		const resize = () => {
			const w = catalogEl.clientWidth;
			const h = catalogEl.clientHeight;
			renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
			renderer.setSize(w, h, false);
		};
		const ro = new ResizeObserver(resize);
		ro.observe(catalogEl);
		resize();

		last = performance.now();
		const loop = (now: number) => {
			raf = requestAnimationFrame(loop);
			const deltaTime = Math.min((now - last) / 1000, 0.05);
			last = now;
			reloj += deltaTime;
			const cRect = canvasEl!.getBoundingClientRect();
			renderer.setScissorTest(true);
			viewers3d.forEach((viewer, i) => {
				const box = viewers[i];
				if (!box) return;
				const r = box.getBoundingClientRect();
				const scissorX = r.left - cRect.left;
				const y = cRect.height - (r.bottom - cRect.top);
				// gentle auto-spin only in the ship demo (dragging works everywhere)
				const mode = viewer.modes[viewer.modeIdx];
				if (!viewer.dragging && mode === 'ship') viewer.rotY += deltaTime * 0.5;
				if (mode[0] !== 'w') viewer.model.rotation.set(viewer.rotX, viewer.rotY, 0);
				updateViewer(viewer, i, deltaTime);
				renderer.setViewport(scissorX, y, r.width, r.height);
				renderer.setScissor(scissorX, y, r.width, r.height);
				const stage = mode[0] === 'w' ? viewer.pattern : undefined;
				if (stage) {
					// map dots keep their size, only shrinking on narrow boxes
					const shrink = Math.min(1, r.width / 245);
					stage.shotMaterial.size = 9 * shrink;
					stage.traceMaterial.size = 8 * shrink;
					renderer.render(stage.scene, patternCamera);
				} else {
					renderer.render(viewer.scene, camera);
				}
			});
			renderer.setScissorTest(false);
		};
		raf = requestAnimationFrame(loop);

		return () => {
			cancelAnimationFrame(raf);
			ro.disconnect();
			viewers3d.forEach((viewer) => {
				viewer.model.traverse((o) => {
					const m = o as THREE.Mesh;
					m.geometry?.dispose?.();
					const mat = m.material as THREE.Material | THREE.Material[] | undefined;
					if (Array.isArray(mat)) mat.forEach((material) => material.dispose());
					else mat?.dispose?.();
				});
				// the wreck shares the model's geometries: only its material needs disposing
				viewer.wreckMat.dispose();
				if (viewer.demoLater) {
					viewer.demoLater.geometry.dispose();
					(viewer.demoLater.material as THREE.Material).dispose();
				}
				viewer.bullets.forEach((b) =>
					b.group.children.forEach((m) => {
						const mm = m as THREE.Mesh;
						mm.geometry?.dispose?.();
						const mat = mm.material as THREE.Material | THREE.Material[] | undefined;
						if (Array.isArray(mat)) mat.forEach((material) => material.dispose());
						else mat?.dispose?.();
					})
				);
				if (viewer.pattern) disposePattern(viewer.pattern);
			});
			dot.dispose();
			rippleGeo.dispose();
			renderer.dispose();
		};
	});
</script>

<ReadingColumn>
	<div class="bestiary">
		<ProjectHeader slug="at-arcade" />
		<ProjectBody
			slug="at-arcade"
			onopen={(index, opener) => {
				shotOpener = opener;
				shot = index;
			}}
		/>

	<div class="cabecera">
		<p class="hint">{strings.bestiary.rotate}</p>
		<button class="btn btn-primary" onclick={() => desktop.open('arcade')}>{strings.bestiary.play}</button>
	</div>

	<div class="catalogo" bind:this={catalogEl}>
		<!-- all 33 viewers render through this one transparent canvas: every
		     frame each box gets its own scissored viewport; the boxes carry the
		     drag events, the arrows keep the clicks -->
		<canvas class="canvas" bind:this={canvasEl}></canvas>

		<h3 class="section-title">{strings.bestiary.playerHeading}</h3>
		<article class="entry">
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="viewer-mini" data-cursor="ew"
				bind:this={viewers[0]}
				onpointerdown={(event) => onViewerDown(0, event)}
				onpointermove={(event) => onViewerMove(0, event)}
				onpointerup={() => onViewerUp(0)}
			>
				<button
					class="nav-arrow left"
					aria-label={strings.bestiary.prev}
					data-cursor="pointer"
					onclick={(event) => {
						event.stopPropagation();
						cycleMode(0, -1);
					}}
				>◀</button>
				<button
					class="nav-arrow right"
					aria-label={strings.bestiary.next}
					data-cursor="pointer"
					onclick={(event) => {
						event.stopPropagation();
						cycleMode(0, 1);
					}}
				>▶</button>
				<span class="mode-caption">{modeLabel(modesOf(0)[modes[0]])}</span>
			</div>
			<div class="texto">
				<h4 class="name">{strings.bestiary.player.name}</h4>
				<p class="pattern">{strings.bestiary.player.desc}</p>
			</div>
		</article>

		<h3 class="section-title enemies-title">{strings.bestiary.enemiesHeading}</h3>
		{#each KINDS as kind, j (kind)}
			{@const i = j + 1}
			{@const info = { modes: modesOf(i), name: strings.bestiary[kind].name, desc: strings.bestiary[kind].desc }}
			<article class="entry" class:reversed={i % 2 === 1}>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="viewer-mini" data-cursor="ew"
					bind:this={viewers[i]}
					onpointerdown={(event) => onViewerDown(i, event)}
					onpointermove={(event) => onViewerMove(i, event)}
					onpointerup={() => onViewerUp(i)}
				>
					<button
						class="nav-arrow left"
						aria-label={strings.bestiary.prev}
						data-cursor="pointer"
						onclick={(event) => {
							event.stopPropagation();
							cycleMode(i, -1);
						}}
					>◀</button>
					<button
						class="nav-arrow right"
						aria-label={strings.bestiary.next}
						data-cursor="pointer"
						onclick={(event) => {
							event.stopPropagation();
							cycleMode(i, 1);
						}}
					>▶</button>
					<span class="mode-caption">{modeLabel(info.modes[modes[i]])}</span>
				</div>
				<div class="texto">
					<h4 class="name">{info.name}</h4>
					<p class="pattern">{info.desc}</p>
				</div>
			</article>
		{/each}

		<h3 class="section-title bosses-title">{strings.bestiary.bossesHeading}</h3>
		<p class="hint pattern-hint">{strings.bestiary.patternHint}</p>
		{#each SCRIPTS as script, i (i)}
			{@const viewerIndex = ENTRIES.length + i}
			{@const info = {
				name: strings.bestiary.bossName(String(i + 1)),
				desc: strings.bestiary['b' + (i + 1)],
				modes: modesOf(viewerIndex)
			}}
			<article class="entry" class:reversed={i % 2 === 1}>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="viewer-mini" data-cursor="ew"
					bind:this={viewers[viewerIndex]}
					onpointerdown={(event) => onViewerDown(viewerIndex, event)}
					onpointermove={(event) => onViewerMove(viewerIndex, event)}
					onpointerup={() => onViewerUp(viewerIndex)}
				>
					<button
						class="nav-arrow left"
						aria-label={strings.bestiary.prev}
						data-cursor="pointer"
						onclick={(event) => {
							event.stopPropagation();
							cycleMode(viewerIndex, -1);
						}}
					>◀</button>
					<button
						class="nav-arrow right"
						aria-label={strings.bestiary.next}
						data-cursor="pointer"
						onclick={(event) => {
							event.stopPropagation();
							cycleMode(viewerIndex, 1);
						}}
					>▶</button>
					<span class="mode-caption">{modeLabel(info.modes[modes[viewerIndex]])}</span>
				</div>
				<div class="texto">
					<h4 class="name">{info.name}</h4>
					<p class="pattern">{info.desc}</p>
				</div>
			</article>
		{/each}
	</div>
	</div>
</ReadingColumn>

{#if shot !== null && atArcade}
	<ShotViewer shots={atArcade.shots} start={shot} onclose={closeShot} />
{/if}

<style>
	/* scroller + reading column come from ReadingColumn (app.css) */
	.bestiary {
		font-family: var(--font-ui);
	}

	/* between the project text and the catalog: rotate hint + play button */
	.cabecera {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-top: 1.2rem;
	}

	.hint {
		margin: 2px 0 0;
		font-family: var(--font-mono);
		font-size: calc(10px * var(--font-esc));
		color: var(--ink-soft);
	}

	.section-title {
		margin: 16px 0 8px;
		font-family: var(--font-display);
		font-size: calc(15px * var(--font-esc));
		color: var(--ink);
	}

	.bosses-title {
		margin-top: 26px;
	}

	.pattern-hint {
		margin: -2px 0 14px;
	}

	.texto {
		margin: 0 0 10px;
		font-size: calc(12.5px * var(--font-esc));
		color: var(--ink-soft);
	}

	/* interleaved catalog: viewer + text alternating sides */
	.catalogo {
		position: relative;
	}

	/* shared WebGL canvas: covers the catalog, transparent, click-through;
	   z-index 1 above the box backdrops, arrows (z-index 2) above it */
	.catalogo .canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 1;
		pointer-events: none;
		display: block;
	}

	.catalogo .entry {
		margin-bottom: 14px;
	}

	.entry {
		display: flex;
		align-items: center;
		gap: 14px;
	}

	.entry.reversed {
		flex-direction: row-reverse;
	}

	/* mini viewer: dark like the game corridor */
	.viewer-mini {
		position: relative;
		width: min(46%, 245px);
		flex: none;
		aspect-ratio: 4 / 3;
		background:
			radial-gradient(circle at 50% 45%, rgba(59, 15, 110, 0.3), transparent 72%),
			#04050d;
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		box-shadow: var(--bevel-in);
		overflow: hidden;
		touch-action: none;
	}


	.nav-arrow {
		position: absolute;
		top: 4px;
		z-index: 2;
		width: 24px;
		height: 20px;
		display: grid;
		place-items: center;
		padding: 0;
		font-family: var(--font-mono);
		font-size: calc(9px * var(--font-esc));
		color: var(--ink);
		background: var(--surface);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-out);
	}

	.nav-arrow.left {
		left: 4px;
	}

	.nav-arrow.right {
		right: 4px;
	}

	.nav-arrow:hover {
		background: var(--panel);
	}

	.mode-caption {
		position: absolute;
		bottom: 4px;
		left: 6px;
		right: 6px;
		text-align: center;
		font-family: var(--font-mono);
		font-size: calc(8.5px * var(--font-esc));
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: #9fe8ff;
	}

	.texto {
		flex: 1;
		min-width: 0;
	}

	.name {
		margin: 0 0 4px;
		font-family: var(--font-display);
		font-size: calc(15px * var(--font-esc));
		color: var(--ink);
	}

	.pattern {
		margin: 0;
		font-size: calc(12.5px * var(--font-esc));
		color: var(--ink-soft);
	}
</style>
