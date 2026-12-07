<script lang="ts">
	// AT://arcade: vector rail shooter (SNES Star Fox style). Fullscreen overlay
	// over the system (ESC exits); tunables and helpers live in lib/arcade/.
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import {
		BLOCK_FIRE_BASE,
		BLOCK_FIRE_FLOOR,
		BLOCK_FIRE_WAVE_GROWTH,
		BOSS_HP_BASE,
		BOSS_HP_CAP,
		BOSS_HP_MULT,
		BOSS_HP_WAVE_GROWTH,
		BOSS_LOOT_BASE,
		BOSS_LOOT_CAP,
		BOSS_LOOT_WAVE_GROWTH,
		BOSS_PATTERN_TIER_PENALTY,
		BOSS_PATTERN_TIME_BASE,
		BOSS_PATTERN_TIME_FLOOR,
		BOSS_PATTERN_TIME_GROWTH,
		DIVER_DASH_BASE,
		DIVER_DASH_CAP,
		DIVER_DASH_WAVE_GROWTH,
		ENEMY_QUANTITY_RATIO,
		ENEMY_SPEED_CAP,
		ENEMY_SPEEDS,
		ENEMY_SPAWN_BASE,
		ENEMY_SPAWN_FLOOR,
		ENEMY_SPAWN_GROWTH,
		FINAL_WAVE,
		GUNSHIP_RETREAT_BASE,
		GUNSHIP_RETREAT_CAP,
		GUNSHIP_RETREAT_WAVE_GROWTH,
		HI_KEY,
		LIM_X,
		LIM_Y_MAX,
		LIM_Y_MIN,
		SECONDS_PER_WAVE,
		STAR_DEPTH,
		STAR_EXIT_Z,
		STREAK_COUNT,
		STREAK_SPEED,
		STREAK_TAIL,
		STREAK_TEAR_BIAS,
		STREAK_TEAR_MAX,
		STREAK_TEAR_MIN,
		TEST_GOD_MODE,
		TEST_SHIP_DAMAGE,
		TEST_START_WAVE,
		VICTORY_END,
		VICTORY_MAX_SPEED,
		VICTORY_WARP_TIME,
		WORLD_SPEED_BASE,
		WORLD_SPEED_CAP,
		WORLD_SPEED_WAVE_GROWTH,
		GRID_MAX_SPEED,
		BULLET_SPEED_CAP,
		bulletSpeedFactor,
		enemySpeedFactor
	} from './config';
	import { clamp, randBetween } from './utils';
	import { disposeAudio, initAudio, playSfx, syncAudio } from './audio';
	import { SCRIPTS } from './bosses';
	import { firePatternStep } from './patterns';
	import { animateDebris, buildPlayer, createDebrisPools, createEnemyPools, spawnDebris } from './enemies';
	import type { Debris } from './enemies';
	import type { Boss, Bullet, Enemy, EnemyKind, Explosion, GameState, Laser, StarLayer } from './types';
	import { circleGeo } from './utils';

	const strings = $derived(ui[i18n.lang]);

	let gameState = $state<GameState>('attract');
	let score = $state(0);
	let hi = $state(loadHi());
	let shield = $state(3);
	let wave = $state(1);
	let newRecord = $state(false);
	let hitFlash = $state(0); // {#key}: every hit re-launches the animation
	let waveBanner = $state(0);
	let warningBanner = $state(0); // warning before each boss
	let bossBar = $state(0); // 0 = hidden; >0 = boss health left
	// test mode (TEST_START_WAVE > 1) never writes the persistent high score
	let testRun = TEST_START_WAVE > 1;
	// victory warp runs while victoryT < VICTORY_END, then the panel appears
	let victoryT = $state(0);
	let victorySpeed = 30;
	let victoryDone = false;
	let warpFlash = $state(0);
	// hyperspace streaks: 2D canvas draws the warp's stretched light (stays on behind the victory sign)
	let streakCanvas: HTMLCanvasElement;
	let streakCtx: CanvasRenderingContext2D | null = null;
	let streaks: {
		angle: number;
		radius: number;
		velocity: number;
		color: string;
		widthMul: number;
		width: number;
		len: number; // tear factor: most rays are short, some rip long
	}[] = [];

	function loadHi(): number {
		if (typeof window === 'undefined') return 0;
		return Number(localStorage.getItem(HI_KEY)) || 0;
	}

	const minimized = $derived(
		desktop.windows.find((window) => window.id === 'arcade')?.minimized ?? false
	);
	$effect(() => {
		if (minimized) pauseGame();
	});

	$effect(() => {
		syncAudio(gameState);
	});

	let wrapEl: HTMLDivElement;
	let canvasEl: HTMLCanvasElement;
	let arcadeEl: HTMLDivElement;

	// World objects (non-reactive)
	let renderer: THREE.WebGLRenderer;
	let scene: THREE.Scene;
	let camera: THREE.PerspectiveCamera;
	let ship: THREE.Group;
	let engineGlow: THREE.Mesh;
	let gridFloor: THREE.GridHelper;
	let gridCeiling: THREE.GridHelper;
	let layers: StarLayer[] = [];
	let starMats: THREE.PointsMaterial[] = []; // faded out by the warp
	let lasers: Laser[] = [];
	let bullets: Bullet[] = [];
	let matLaser: THREE.MeshBasicMaterial;
	let matReflected: THREE.MeshBasicMaterial;
	let matBossCore: THREE.LineBasicMaterial;
	let bossGeos: THREE.BufferGeometry[] = [];
	let matCore: THREE.LineBasicMaterial; // fuselage: color = shield level
	let matWings: THREE.LineBasicMaterial; // same color, muted tone
	const scratchCore = new THREE.Color();
	const scratchWing = new THREE.Color();
	const WING_MUTED = new THREE.Color(0x585f66); // desaturation target
	let explosions: Explosion[] = [];
	let pools: Record<EnemyKind, Enemy[]>;
	let allEnemies: Enemy[];
	let debrisPools: Record<EnemyKind, Debris[]>;
	let boss: Boss;

	// Internal game state
	let raf = 0;
	let last = 0;
	let time = 0; // world clock (s)
	let waveT = 0; // time inside the normal wave
	let spawnT = 0;
	let cooldown = 0;
	let invuln = 0;
	let shakeT = 0;
	let velX = 0;
	let velY = 0;

	const keys = new Set<string>();
	let firing = false; // left button held
	let autoFiring = $state(false); // right-click toggle: fires hands-free

	// fuselage color by shield (3 green · 2 yellow · 1 red); blinks between colors on gain/loss
	const shieldColor = (n: number) => (n >= 3 ? 0x39ff14 : n === 2 ? 0xffd166 : 0xff3b30);
	let coreBlink = 0;
	let coreFrom = 0x39ff14;

	function startCoreBlink(fromShield: number) {
		coreFrom = shieldColor(fromShield);
		coreBlink = 1.2;
	}

	function pauseGame() {
		if (gameState !== 'playing') return;
		gameState = 'paused';
		keys.clear();
		firing = false;
	}

	function startGame() {
		// runs after a user gesture: here the browser allows audio on
		initAudio();
		score = 0;
		shield = 3;
		wave = TEST_START_WAVE; // test mode: every per-wave effect derives from this
		testRun = TEST_START_WAVE > 1;
		newRecord = false;
		waveT = 0;
		spawnT = 0.9;
		cooldown = 0;
		invuln = 1.2; // initial grace
		coreBlink = 0;
		autoFiring = false;
		velX = 0;
		velY = 0;
		victoryT = 0;
		victorySpeed = 30;
		victoryDone = false;
		camera.fov = 62; // undo a previous warp's dolly-zoom
		camera.updateProjectionMatrix();
		clearWorld();
		boss.phase = 'none';
		boss.group.visible = false;
		bossBar = 0;
		ship.visible = true;
		ship.position.set(0, -1, 0);
		gameState = 'playing';
	}

	/** Run won: hostiles cleared, light-speed warp, then the victory panel. */
	function startVictory() {
		gameState = 'victory';
		victoryT = 0;
		victorySpeed = 30;
		victoryDone = false;
		autoFiring = false;
		firing = false;
		keys.clear();
		clearHostiles();
		bossBar = 0;
		waveBanner = FINAL_WAVE;
	}

	function clearWorld() {
		for (const enemy of allEnemies) {
			enemy.alive = false;
			enemy.group.visible = false;
		}
		for (const laser of lasers) {
			laser.active = false;
			laser.reflected = false;
			laser.mesh.material = matLaser;
			laser.mesh.visible = false;
		}
		for (const bullet of bullets) {
			bullet.active = false;
			bullet.group.visible = false;
		}
		for (const explosion of explosions) {
			explosion.active = false;
			explosion.mesh.visible = false;
		}
		for (const kind in debrisPools) {
			for (const debris of debrisPools[kind as EnemyKind]) {
				debris.active = false;
				debris.group.visible = false;
			}
		}
	}

	function onKeyDown(event: KeyboardEvent) {
		const key = event.key.toLowerCase();
		// ESC exits the fullscreen game, even without window focus
		if (key === 'escape') {
			event.preventDefault();
			desktop.close('arcade');
			return;
		}
		if (desktop.focusedId() !== 'arcade') return;
		const isGameKey =
			key === ' ' || key.startsWith('arrow') || 'wasd'.includes(key) || key === 'p' || key === 'enter';
		if (!isGameKey) return;
		event.preventDefault();
		if (key === 'p') {
			if (gameState === 'playing') pauseGame();
			else if (gameState === 'paused') gameState = 'playing';
			return;
		}
		if (key === 'enter' && (gameState === 'over' || gameState === 'victory')) {
			startGame();
			return;
		}
		if (key === ' ' && gameState === 'attract') {
			startGame();
			return;
		}
		if (gameState !== 'playing') return;
		if (key === ' ') autoFiring = false; // manual space takes over
		keys.add(key);
	}

	function onKeyUp(event: KeyboardEvent) {
		keys.delete(event.key.toLowerCase());
	}

	function onDown(event: MouseEvent) {
		// right click: toggles the hands-free auto-fire mode
		if (event.button === 2) {
			if (gameState === 'playing') autoFiring = !autoFiring;
			return;
		}
		if (event.button !== 0) return;
		// overlay is a portal on document.body: request focus directly
		desktop.focus('arcade');
		if (gameState === 'attract') startGame();
		else if (gameState === 'playing') {
			autoFiring = false; // manual fire takes over
			firing = true;
		}
	}

	function onUp() {
		firing = false;
	}

	function damage() {
		if (invuln > 0 || TEST_GOD_MODE === 1) return; // god mode: intangible
		playSfx('destruccion', 0.3);
		startCoreBlink(shield);
		shield--;
		hitFlash++;
		shakeT = 0.5;
		invuln = 1.5;
		if (shield <= 0) {
			playSfx('muerte', 0.45);
			explosionAt(ship.position.x, ship.position.y, 0, true);
			explosionAt(ship.position.x, ship.position.y, 0, true);
			ship.visible = false;
			if (score > hi && !testRun) {
				hi = score;
				newRecord = true;
				localStorage.setItem(HI_KEY, String(hi));
			}
			clearHostiles();
			bossBar = 0;
			gameState = 'over';
		}
	}

	/** On death: enemies, bullets and boss disappear (the ship already exploded). */
	function clearHostiles() {
		for (const enemy of allEnemies) deactivate(enemy);
		for (const bullet of bullets) {
			bullet.active = false;
			bullet.group.visible = false;
		}
		boss.phase = 'none';
		boss.group.visible = false;
	}

	function deactivate(event: Enemy) {
		event.alive = false;
		event.group.visible = false;
	}

	function loop(now: number) {
		raf = requestAnimationFrame(loop);
		const deltaTime = Math.min((now - last) / 1000, 0.05);
		last = now;
		if (gameState === 'playing' && desktop.focusedId() !== 'arcade') pauseGame();
		if (gameState === 'paused') return; // frozen frame: not even rendered
		time += deltaTime;
		update(deltaTime);
		renderer.render(scene, camera);
	}

	function update(deltaTime: number) {
		const playing = gameState === 'playing';

		if (playing) {
			if (boss.phase !== 'none') {
				updateBoss(deltaTime);
			} else if (wave % 5 === 0) {
				// boss wave: script entrance (no normal enemies); scripts repeat with rising tier
				boss.idx = wave / 5;
				const script = SCRIPTS[(boss.idx - 1) % SCRIPTS.length];
				boss.tier = Math.floor((boss.idx - 1) / SCRIPTS.length);
				boss.weapons = script.weapons;
				boss.patternIndex = 0;
				boss.pattern = script.weapons[0];
				boss.fx = script.fx;
				boss.fy = script.fy;
				boss.ax = script.ax;
				boss.ay = script.ay;
				boss.hpMax = Math.min(BOSS_HP_CAP, (BOSS_HP_BASE + (boss.idx - 1) * BOSS_HP_WAVE_GROWTH) * BOSS_HP_MULT);
				boss.hp = boss.hpMax;
				boss.phase = 'notice';
				boss.time = 0;
				boss.deathT = 0;
				boss.nextAt = 0.15;
				boss.group.visible = false;
				matBossCore.color.setHex(script.color);
				boss.core.geometry = bossGeos[script.geo];
				bossBar = 1;
				warningBanner++;
			} else {
				waveT += deltaTime;
				if (waveT >= SECONDS_PER_WAVE) {
					waveT = 0;
					wave++;
					waveBanner = wave;
				}
				spawnEnemy(deltaTime);
			}
		}

		if (gameState !== 'victory') {
			for (const m of starMats) m.opacity = m.userData.base;
		}

		// world speeds up every wave, like Tetris; the warp eases it to light speed
		const ws = playing
			? Math.min(WORLD_SPEED_CAP, WORLD_SPEED_BASE + (wave - 1) * WORLD_SPEED_WAVE_GROWTH)
			: gameState === 'victory'
				? victorySpeed
				: 11;
		// grid scroll capped readable: faster strobes and looks frozen (streaks carry the speed)
		const gridWs = Math.min(GRID_MAX_SPEED, ws);
		const step = (((gridWs * deltaTime) % 4) + 4) % 4;
		gridFloor.position.z = (gridFloor.position.z + step) % 4;
		gridCeiling.position.z = (gridCeiling.position.z + step) % 4;
		for (const layer of layers) {
			// per-star recycling: modulo over the whole object emptied the sky each cycle
			const attr = layer.geo.getAttribute('position') as THREE.BufferAttribute;
			const arr = attr.array as Float32Array;
			for (let i = 0; i < arr.length; i += 3) {
				let z = arr[i + 2] + ws * deltaTime * layer.factor;
				if (z > STAR_EXIT_Z) z -= STAR_DEPTH;
				arr[i + 2] = z;
			}
			attr.needsUpdate = true;
		}

		if (invuln > 0) invuln -= deltaTime;
		if (shakeT > 0) shakeT -= deltaTime;

		// fuselage/laser color follows the shield; wings mirror it muted
		if (coreBlink > 0) coreBlink -= deltaTime;
		const blinking = coreBlink > 0;
		const useOld = blinking && Math.floor(coreBlink / 0.15) % 2 === 0;
		scratchCore.setHex(useOld ? coreFrom : shieldColor(shield));
		matCore.color.copy(scratchCore);
		matLaser.color.copy(scratchCore);
		scratchWing.copy(scratchCore).lerp(WING_MUTED, 0.75).multiplyScalar(0.6);
		matWings.color.copy(scratchWing);

		if (playing) {
			moveShip(deltaTime);
			handleShooting(deltaTime);
		} else if (gameState === 'victory') {
			// warp: streaks + dolly-zoom + vibration; steering still works
			victoryT += deltaTime;
			const ramp = Math.min(1, victoryT / VICTORY_WARP_TIME);
			victorySpeed = 30 + (VICTORY_MAX_SPEED - 30) * ramp * ramp;
			camera.fov = 62 + ramp * 40;
			camera.updateProjectionMatrix();
			const starFade = 1 - ramp;
			for (const m of starMats) m.opacity = m.userData.base * starFade;
			// pilot hands over: the ship glides to the center on its own
			velX = 0;
			velY = 0;
			ship.position.x += (0 - ship.position.x) * Math.min(1, deltaTime * 2.5);
			ship.position.y += (0 - ship.position.y) * Math.min(1, deltaTime * 2.5);
			ship.rotation.z = Math.sin(time * 30) * 0.02;
			ship.rotation.x = 0;
			if (victoryT >= VICTORY_END && !victoryDone) {
				victoryDone = true;
				warpFlash++; // {#key}: relaunches the white flash
				if (score > hi && !testRun) {
					hi = score;
					newRecord = true;
					localStorage.setItem(HI_KEY, String(hi));
				}
			}
		} else if (gameState !== 'over') {
			ship.visible = true;
			ship.position.set(Math.sin(time * 0.7) * 1.3, -0.7 + Math.sin(time * 1.1) * 0.35, 0);
			ship.rotation.z = Math.sin(time * 0.8) * 0.3;
			ship.rotation.x = 0;
		}
		engineGlow.scale.setScalar(0.85 + Math.sin(time * 21) * 0.2);

		moveEnemies(deltaTime);
		moveLasers(deltaTime);
		moveBullets(deltaTime);
		animateExplosions(deltaTime);
		animateDebris(debrisPools, deltaTime);
		if (playing) collisions();

		const shX = shakeT > 0 ? (Math.random() - 0.5) * shakeT * 0.9 : 0;
		const shY = shakeT > 0 ? (Math.random() - 0.5) * shakeT * 0.9 : 0;
		camera.position.set(ship.position.x * 0.32 + shX, 2.0 + ship.position.y * 0.2 + shY, 9);
		camera.lookAt(ship.position.x * 0.55, ship.position.y * 0.55, -40);

		drawStreaks(deltaTime);
	}

	function moveShip(deltaTime: number) {
		const left = keys.has('arrowleft') || keys.has('a') ? 1 : 0;
		const right = keys.has('arrowright') || keys.has('d') ? 1 : 0;
		const up = keys.has('arrowup') || keys.has('w') ? 1 : 0;
		const down = keys.has('arrowdown') || keys.has('s') ? 1 : 0;
		const targetX = (right - left) * 13;
		const targetY = (up - down) * 11;
		velX += (targetX - velX) * Math.min(1, deltaTime * 8);
		velY += (targetY - velY) * Math.min(1, deltaTime * 8);
		ship.position.x = clamp(ship.position.x + velX * deltaTime, -LIM_X, LIM_X);
		ship.position.y = clamp(ship.position.y + velY * deltaTime, LIM_Y_MIN, LIM_Y_MAX);
		// banking and pitch, Star Fox style
		ship.rotation.z = -velX * 0.05;
		ship.rotation.x = velY * 0.035;
		ship.visible = invuln <= 0 || Math.floor(invuln * 10) % 2 === 0;
	}

	function handleShooting(deltaTime: number) {
		cooldown -= deltaTime;
		if ((firing || autoFiring || keys.has(' ')) && cooldown <= 0) {
			cooldown = 0.16;
			fireLaser(-0.5);
			fireLaser(0.5);
			playSfx('laser', 0.12); // one sound per volley, not per laser
		}
	}

	function fireLaser(dx: number) {
		const laser = lasers.find((candidate) => !candidate.active);
		if (!laser) return;
		laser.active = true;
		laser.reflected = false;
		laser.mesh.material = matLaser;
		laser.mesh.visible = true;
		laser.mesh.position.set(ship.position.x + dx, ship.position.y - 0.02, -0.9);
	}

	// Enemies

	function pickEnemyKind(): EnemyKind {
		const w = wave;
		// TEST: to force one kind, for example [['reflector', 1]] as the only table entry
		const table: [EnemyKind, number][] = [
			['dart', 0.28],
			['weaver', w >= 2 ? 0.13 : 0],
			['ring', w >= 2 ? 0.07 : 0],
			['kamikaze', w >= 3 ? 0.09 : 0],
			['block', w >= 3 ? 0.08 : 0],
			['hunter', w >= 4 ? 0.1 : 0],
			['spinner', w >= 5 ? 0.06 : 0],
			['diver', w >= 6 ? 0.08 : 0],
			['mine', w >= 6 ? 0.06 : 0],
			['ghost', w >= 6 ? 0.07 : 0],
			['gunship', w >= 7 ? 0.06 : 0],
			['reflector', w >= 8 ? 0.06 : 0]
		];
		const total = table.reduce((s, [, p]) => s + p, 0);
		let roll = Math.random() * total;
		for (const [kind, p] of table) {
			roll -= p;
			if (roll <= 0) return kind;
		}
		return 'dart';
	}

	function spawnEnemy(deltaTime: number) {
		spawnT -= deltaTime;
		if (spawnT > 0) return;
		spawnT =
			(Math.max(ENEMY_SPAWN_FLOOR, ENEMY_SPAWN_BASE - wave * ENEMY_SPAWN_GROWTH) *
				(0.7 + Math.random() * 0.6)) /
			ENEMY_QUANTITY_RATIO;
		const kind = pickEnemyKind();
		const enemy = pools[kind].find((candidate) => !candidate.alive);
		if (!enemy) return;
		enemy.alive = true;
		enemy.group.visible = true;
		enemy.phase = Math.random() * Math.PI * 2;
		enemy.fireT = 1.4;
		enemy.vx = 0;
		enemy.vy = 0;
		enemy.lifeT = 0;
		enemy.pulse = 0;
		enemy.shield = 0;
		enemy.shieldMax = 0;
		enemy.baseY = kind === 'ring' ? randBetween(-0.3, 2.3) : randBetween(-1.7, 2.5);
		switch (kind) {
			case 'dart':
				enemy.baseX = randBetween(-7.3, 7.3);
				enemy.hp = 1;
				enemy.colRadius = 0.6;
				enemy.pts = 100;
				break;
			case 'weaver':
				enemy.baseX = randBetween(-5.9, 5.9);
				enemy.baseY = randBetween(-1.3, 1.5);
				enemy.hp = 1;
				enemy.colRadius = 0.65;
				enemy.pts = 150;
				break;
			case 'block':
				enemy.baseX = randBetween(-7.5, 7.5);
				enemy.hp = 2;
				enemy.shieldMax = 1;
				enemy.shield = 1;
				enemy.colRadius = 0.9;
				enemy.pts = 250;
				break;
			case 'ring':
				enemy.baseX = randBetween(-7.5, 7.5);
				enemy.hp = 4;
				enemy.colRadius = 1.55;
				enemy.pts = 400;
				break;
			case 'hunter':
				enemy.baseX = randBetween(-7.5, 7.5);
				enemy.hp = 1;
				enemy.colRadius = 0.6;
				enemy.pts = 200;
				break;
			case 'diver': {
				const side = Math.random() < 0.5 ? -1 : 1;
				enemy.baseX = side * LIM_X;
				enemy.vx = -side * Math.min(DIVER_DASH_CAP, DIVER_DASH_BASE + wave * DIVER_DASH_WAVE_GROWTH);
				enemy.vy = (0 - enemy.baseY) * 0.3;
				enemy.hp = 1;
				enemy.colRadius = 0.6;
				enemy.pts = 200;
				break;
			}
			case 'spinner':
				enemy.baseX = randBetween(-7.0, 7.0);
				enemy.hp = 3;
				enemy.colRadius = 1.05;
				enemy.pts = 200;
				break;
			case 'mine':
				enemy.baseX = randBetween(-6.8, 6.8);
				enemy.hp = 1;
				enemy.colRadius = 0.5;
				enemy.pts = 75;
				break;
			case 'gunship':
				enemy.baseX = randBetween(-4.6, 4.6);
				enemy.hp = 2;
				enemy.shieldMax = 1;
				enemy.shield = 1;
				enemy.colRadius = 0.95;
				enemy.pts = 300;
				break;
			case 'ghost':
				enemy.baseX = randBetween(-6.2, 6.2);
				enemy.baseY = randBetween(-1.4, 1.7);
				enemy.hp = 1;
				enemy.colRadius = 0.62;
				enemy.pts = 250;
				break;
			case 'reflector':
				enemy.baseX = randBetween(-7.4, 7.4);
				enemy.hp = 1;
				enemy.shieldMax = 2;
				enemy.shield = 2;
				enemy.colRadius = 0.85;
				enemy.pts = 350;
				break;
			case 'kamikaze':
				enemy.baseX = randBetween(-7.8, 7.8);
				enemy.hp = 1;
				enemy.colRadius = 0.65;
				enemy.pts = 150;
				break;
		}
		enemy.vz = Math.min(ENEMY_SPEEDS[kind].cap, ENEMY_SPEEDS[kind].base + wave * ENEMY_SPEEDS[kind].growth);
		enemy.vz *= enemySpeedFactor(wave);
		enemy.group.position.set(enemy.baseX, enemy.baseY, -168);
	}

	/** Fires a bullet crossing the ship plane exactly at (cx, cy), clamped to the action zone. */
	function fireBulletAt(x: number, y: number, z: number, cx: number, cy: number, vz: number) {
		const time = Math.max(0.3, -z / vz); // seconds until it reaches the ship plane
		const tx = clamp(cx, -LIM_X, LIM_X);
		const ty = clamp(cy, LIM_Y_MIN, LIM_Y_MAX);
		fireBullet(x, y, z, (tx - x) / time, (ty - y) / time, vz);
	}

	/** Fan of n bullets spread over the ship's zone; sep = spacing at the ship plane. */
	function fanShot(x: number, y: number, z: number, n: number, sep: number, vz: number) {
		for (let i = 0; i < n; i++) {
			const cx = ship.position.x + (i - (n - 1) / 2) * sep;
			fireBulletAt(x, y, z, cx, ship.position.y, vz);
		}
	}

	/** Ring of n bullets crossing around the ship: escape through a gap. */
	function ringShot(x: number, y: number, z: number, n: number, radius: number, vz: number, offset = 0) {
		for (let i = 0; i < n; i++) {
			const angle = (i / n) * Math.PI * 2 + offset;
			const cx = ship.position.x + Math.cos(angle) * radius;
			const cy = ship.position.y + Math.sin(angle) * radius * 0.8;
			fireBulletAt(x, y, z, cx, cy, vz);
		}
	}

	function fireBullet(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
		const bullet = bullets.find((x2) => !x2.active);
		if (!bullet) return;
		// scale all velocity components so the crossing points stay as designed
		const f = bulletSpeedFactor(wave);
		bullet.active = true;
		bullet.group.visible = true;
		bullet.group.position.set(x, y, z);
		bullet.vx = vx * f;
		bullet.vy = vy * f;
		bullet.vz = vz * f;
	}

	/** The ghost is intangible while its phase is "active". */
	function ghostActive(event: Enemy): boolean {
		return Math.sin(time * 2.1 + event.phase) > 0.25;
	}

	function moveEnemies(deltaTime: number) {
		for (const enemy of allEnemies) {
			if (!enemy.alive) continue;
			const group = enemy.group;
			group.position.z += enemy.vz * deltaTime;
			// shield ring: visible while it holds, flashes when absorbing
			if (enemy.pulse > 0) enemy.pulse -= deltaTime * 2.5;
			if (enemy.shieldRing) {
				(enemy.shieldRing.material as THREE.LineBasicMaterial).opacity =
					enemy.shield > 0 ? 0.3 + Math.max(0, enemy.pulse) * 0.7 : 0;
			}
			if (enemy.kind === 'ghost') {
				const alpha = ghostActive(enemy) ? 0.14 : 0.95;
				((enemy.group.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity =
					alpha;
			}
			switch (enemy.kind) {
				case 'dart':
					group.position.x = enemy.baseX + Math.sin(time * 2.2 + enemy.phase) * 0.7;
					group.rotation.z += deltaTime * 2;
					group.rotation.x += deltaTime * 1.3;
					break;
				case 'weaver':
					group.position.x = enemy.baseX + Math.sin(time * 3.1 + enemy.phase) * 2.1;
					group.position.y = enemy.baseY + Math.cos(time * 2.4 + enemy.phase) * 0.9;
					group.rotation.y += deltaTime * 3;
					break;
				case 'hunter': {
					// homing: corrects course towards the ship with limited turn
					enemy.vx = clamp(enemy.vx + clamp(ship.position.x - group.position.x, -1, 1) * 4.5 * deltaTime, -6, 6);
					enemy.vy = clamp(enemy.vy + clamp(ship.position.y - group.position.y, -1, 1) * 3.5 * deltaTime, -5, 5);
					group.position.x += enemy.vx * deltaTime;
					group.position.y += enemy.vy * deltaTime;
					group.rotation.z = -enemy.vx * 0.12;
					break;
				}
				case 'diver': {
					// diver: on reaching an edge it re-aims at your position and dashes again
					group.position.x += enemy.vx * deltaTime;
					group.position.y += enemy.vy * deltaTime;
					if ((enemy.vx > 0 && group.position.x >= LIM_X) || (enemy.vx < 0 && group.position.x <= -LIM_X)) {
						group.position.x = clamp(group.position.x, -LIM_X, LIM_X);
						enemy.vx = Math.sign(ship.position.x - group.position.x || 1) * Math.abs(enemy.vx);
						enemy.vy = clamp((ship.position.y - group.position.y) * 0.6, -6, 6);
					}
					if (group.position.y <= LIM_Y_MIN || group.position.y >= LIM_Y_MAX) {
						group.position.y = clamp(group.position.y, LIM_Y_MIN, LIM_Y_MAX);
						enemy.vy = Math.sign(ship.position.y - group.position.y || 1) * Math.abs(enemy.vy);
					}
					group.rotation.z += deltaTime * 5 * Math.sign(enemy.vx || 1);
					break;
				}
				case 'block':
					enemy.fireT -= deltaTime;
					if (enemy.fireT <= 0 && group.position.z > -125 && group.position.z < -8) {
						fanShot(group.position.x, group.position.y, group.position.z, 1, 0, 30);
						enemy.fireT = Math.max(BLOCK_FIRE_FLOOR, BLOCK_FIRE_BASE - wave * BLOCK_FIRE_WAVE_GROWTH);
					}
					group.rotation.y += deltaTime * 0.7;
					break;
				case 'ring':
					group.rotation.z += deltaTime * 0.6;
					break;
				case 'spinner': {
					// orbiters keyed to hp (per frame, pools need no reset); hits slow it too
					const a1 = time * 2.6 + enemy.phase;
					group.children[1].visible = enemy.hp >= 2;
					group.children[2].visible = enemy.hp >= 3;
					group.children[1].position.set(Math.cos(a1) * 0.95, Math.sin(a1) * 0.95, 0);
					group.children[2].position.set(Math.cos(a1 + Math.PI) * 0.95, Math.sin(a1 + Math.PI) * 0.95, 0);
					group.rotation.z += deltaTime * 0.4;
					break;
				}
				case 'mine': {
					// slow pulsing drift; if it reaches your height, it bursts
					group.position.x = enemy.baseX + Math.sin(time * 0.9 + enemy.phase) * 1.2;
					group.rotation.y += deltaTime * 1.5;
					const pulse = 1 + Math.sin(time * 6 + enemy.phase) * 0.18;
					group.scale.setScalar(pulse);
					if (group.position.z > -7) {
						// detonates on its own: shrapnel ring right around the ship
						ringShot(group.position.x, group.position.y, group.position.z, 6, 2.2, enemy.vz + 5, enemy.phase);
						if (!spawnDebris(debrisPools, enemy.kind, group.position, group.rotation)) {
							explosionAt(group.position.x, group.position.y, group.position.z, false);
						}
						const dx = group.position.x - ship.position.x;
						const dy = group.position.y - ship.position.y;
						if (dx * dx + dy * dy < 4.4) damage();
						deactivate(enemy);
					}
					break;
				}
				case 'gunship':
					// enters, strafes dropping fans at mid distance, then retreats
					if (group.position.z < -70) {
						// entrance: nothing extra
					} else if (enemy.lifeT < 11) {
						enemy.lifeT += deltaTime;
						group.position.x = enemy.baseX + Math.sin(time * 1.1 + enemy.phase) * 3.4;
						enemy.fireT -= deltaTime;
						if (enemy.fireT <= 0) {
							fanShot(group.position.x, group.position.y, group.position.z, 3, 1.8, 28);
							enemy.fireT = 2.1;
						}
					} else {
						group.position.z +=
							Math.min(GUNSHIP_RETREAT_CAP, GUNSHIP_RETREAT_BASE + wave * GUNSHIP_RETREAT_WAVE_GROWTH) * deltaTime;
					}
					group.rotation.z = Math.cos(time * 1.1 + enemy.phase) * 0.12;
					break;
				case 'kamikaze': {
					// chases you non-stop; charge ~1/3 approach speed, capped below the ship's 13
					const speed = Math.min(12, (ENEMY_SPEEDS.kamikaze.base + wave * ENEMY_SPEEDS.kamikaze.growth) * 0.36);
					const dx = ship.position.x - group.position.x;
					const dy = ship.position.y - group.position.y;
					const len = Math.hypot(dx, dy) || 1;
					group.position.x += (dx / len) * speed * deltaTime;
					group.position.y += (dy / len) * speed * deltaTime;
					group.rotation.z += deltaTime * 6;
					const blink = 0.55 + Math.sin(time * 12 + enemy.phase) * 0.45;
					((group.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity =
						blink;
					group.scale.setScalar(1 + Math.sin(time * 12) * 0.14);
					break;
				}
				case 'ghost':
					// tight sway: the trick is to hit it when it materializes
					group.position.x = enemy.baseX + Math.sin(time * 2.6 + enemy.phase) * 1.8;
					group.position.y = enemy.baseY + Math.cos(time * 1.9 + enemy.phase) * 0.7;
					group.rotation.z += deltaTime * 0.8;
					break;
			}
			// action zone = where the ship can move and shoot: nothing lingers outside
			group.position.x = clamp(group.position.x, -LIM_X, LIM_X);
			group.position.y = clamp(group.position.y, LIM_Y_MIN, LIM_Y_MAX);
			if (group.position.z > 14 || Math.abs(group.position.x) > 30 || Math.abs(group.position.y) > 30)
				deactivate(enemy);
		}
	}

	// Boss (every 5 waves, bullet-hell style)

	function updateBoss(deltaTime: number) {
		if (boss.phase === 'notice') {
			boss.time += deltaTime;
			if (boss.time >= 1.7) {
				boss.phase = 'entering';
				boss.group.visible = true;
				boss.group.position.set(0, 0.4, -170);
			}
			return;
		}
		if (boss.phase === 'entering') {
			boss.group.position.z += 46 * deltaTime;
			spinBoss(deltaTime, 0);
			if (boss.group.position.z >= -36) {
				boss.group.position.z = -36;
				boss.phase = 'fight';
				boss.time = 0;
				boss.patternT = 1.1;
				boss.stepT = 0.3;
				boss.ang = 0;
				boss.ringAngle = 0;
				boss.burstCount = 0;
			}
			return;
		}
		if (boss.phase === 'fight') {
			boss.time += deltaTime;
			// its script own dance: it stays distant and shoots
			boss.group.position.x = Math.sin(boss.time * boss.fx) * boss.ax;
			boss.group.position.y = 0.4 + Math.sin(boss.time * boss.fy + 1) * boss.ay;
			spinBoss(deltaTime, boss.idx);
			boss.patternT -= deltaTime;
			boss.stepT -= deltaTime;
			if (boss.patternT <= 0) {
				boss.patternT = Math.max(BOSS_PATTERN_TIME_FLOOR, BOSS_PATTERN_TIME_BASE - (boss.idx - 1) * BOSS_PATTERN_TIME_GROWTH - boss.tier * BOSS_PATTERN_TIER_PENALTY);
				boss.patternIndex = (boss.patternIndex + 1) % boss.weapons.length;
				boss.pattern = boss.weapons[boss.patternIndex];
				boss.stepT = 0.25;
				boss.burstCount = 0;
			}
			// the less health, the faster it shoots
			const haste = 1 - (1 - boss.hp / boss.hpMax) * 0.3;
			if (boss.stepT <= 0) firePattern(boss, haste);
			return;
		}
		if (boss.phase === 'dying') {
			// chain of explosions before the final blast
			boss.deathT += deltaTime;
			boss.group.position.x += (Math.random() - 0.5) * deltaTime * 8;
			boss.core.rotation.y += deltaTime * 7;
			if (boss.deathT >= boss.nextAt) {
				boss.nextAt += 0.15;
				const p = boss.group.position;
				explosionAt(
					p.x + (Math.random() - 0.5) * 4,
					p.y + (Math.random() - 0.5) * 3,
					p.z,
					Math.random() < 0.5
				);
			}
			if (boss.deathT >= 1.35) {
				const p = boss.group.position;
				explosionAt(p.x, p.y, p.z, true);
				explosionAt(p.x, p.y, p.z, true);
				boss.group.visible = false;
				boss.phase = 'none';
				bossBar = 0;
				// loot: score + one shield back (never above 3) + breather
				score += Math.min(BOSS_LOOT_CAP, BOSS_LOOT_BASE + (boss.idx - 1) * BOSS_LOOT_WAVE_GROWTH);
				if (shield < 3) {
					startCoreBlink(shield); // gain: blinks upward
					shield++;
				}
				playSfx('destruccion', 0.45);
				if (boss.idx >= FINAL_WAVE / 5) {
					// final boss (wave 100) fell: warp begins, run won
					startVictory();
					return;
				}
				wave++;
				waveBanner = wave;
				waveT = 0;
				spawnT = 2.4;
			}
		}
	}

	function spinBoss(deltaTime: number, idx: number) {
		boss.core.rotation.y += deltaTime * (0.8 + idx * 0.15);
		boss.core.rotation.x += deltaTime * 0.5;
		boss.ringAngle += deltaTime * 1.4;
		boss.ring.rotation.z = boss.ringAngle;
		boss.ring.rotation.x = Math.sin(boss.ringAngle * 0.6) * 0.35;
		boss.pods.forEach((pod, i) => {
			pod.position.set(
				Math.sin(boss.ringAngle * 0.8 + (i * Math.PI) / 2) * 3.4,
				Math.cos(boss.ringAngle * 0.8 + (i * Math.PI) / 2) * 1.4,
				0
			);
			pod.rotation.y += deltaTime * 2;
		});
	}

	/** One boss trigger: the shared generator (patterns.ts) names where each shot
	 *  crosses the ship plane; fireBulletAt turns that into a velocity. */
	function firePattern(boss: Boss, haste: number) {
		const pos = boss.group.position;
		const { shots, stepT } = firePatternStep(
			boss.pattern,
			boss,
			{ idx: boss.idx, tier: boss.tier, shipX: ship.position.x, shipY: ship.position.y, clock: time, haste }
		);
		for (const shot of shots) fireBulletAt(pos.x, pos.y, pos.z, shot.cx, shot.cy, shot.vz);
		if (stepT > 0) boss.stepT = stepT;
	}

	// Projectiles and explosions

	function moveLasers(deltaTime: number) {
		for (const laser of lasers) {
			if (!laser.active) continue;
			// reflected lasers fly back slower (+Z): dodgeable
			laser.mesh.position.z += (laser.reflected ? 90 : -130) * deltaTime;
			if (laser.mesh.position.z < -180 || laser.mesh.position.z > 16) {
				laser.active = false;
				laser.mesh.visible = false;
			}
		}
	}

	function moveBullets(deltaTime: number) {
		for (const bullet of bullets) {
			if (!bullet.active) continue;
			bullet.group.position.x += bullet.vx * deltaTime;
			bullet.group.position.y += bullet.vy * deltaTime;
			bullet.group.position.z += bullet.vz * deltaTime;
			const p = bullet.group.position;
			if (p.z > 14 || Math.abs(p.x) > 45 || Math.abs(p.y) > 45) {
				bullet.active = false;
				bullet.group.visible = false;
			}
		}
	}

	function explosionAt(x: number, y: number, z: number, big: boolean) {
		const explosion = explosions.find((x2) => !x2.active);
		if (!explosion) return;
		explosion.active = true;
		explosion.t = 0;
		explosion.dur = big ? 0.55 : 0.28;
		explosion.mesh.visible = true;
		explosion.mesh.position.set(x, y, z);
		explosion.mesh.scale.setScalar(big ? 0.5 : 0.22);
	}

	function animateExplosions(deltaTime: number) {
		for (const explosion of explosions) {
			if (!explosion.active) continue;
			explosion.t += deltaTime;
			const p = explosion.t / explosion.dur;
			if (p >= 1) {
				explosion.active = false;
				explosion.mesh.visible = false;
				continue;
			}
			explosion.mesh.scale.setScalar(0.22 + p * (explosion.dur > 0.4 ? 2.1 : 0.8));
			(explosion.mesh.material as THREE.LineBasicMaterial).opacity = 1 - p;
			explosion.mesh.rotation.z += deltaTime * 4;
		}
	}

	/** Victory warp streaks: spectral rays from a warm core, kept on behind the victory panel. */
	function drawStreaks(deltaTime: number) {
		const ctx = streakCtx;
		if (!ctx) return;
		const w = streakCanvas.width;
		const h = streakCanvas.height;
		if (gameState !== 'victory') {
			// leaving the warp: clear once and stay hidden
			if (streakCanvas.style.opacity !== '0') {
				ctx.clearRect(0, 0, w, h);
				streakCanvas.style.opacity = '0';
			}
			return;
		}
		const intensity = Math.min(1, victoryT / VICTORY_WARP_TIME);
		streakCanvas.style.opacity = String(Math.min(1, intensity * 1.4)); // takes over fast
		ctx.clearRect(0, 0, w, h);
		ctx.globalCompositeOperation = 'lighter';
		// the vanishing point leans against the ship, selling the depth
		const cx = w / 2 - ship.position.x * 14;
		const cy = h / 2 - ship.position.y * 10;
		const maxR = Math.hypot(w, h) * 0.62;
		for (const streak of streaks) {
			const prev = streak.radius;
				// at full intensity the trails sweep the whole screen
			streak.radius +=
				(0.05 + streak.radius * 1.5) * streak.velocity * deltaTime * (0.45 + intensity * 3.4) * STREAK_SPEED;
			if (streak.radius >= 1) {
				// left the screen: reborn at the vanishing point
				streak.angle = Math.random() * Math.PI * 2;
				streak.radius = Math.random() * 0.02;
				continue;
			}
				// tail grows with the warp and the ray's tear factor
			const tail = Math.max(prev, streak.radius - (0.1 + intensity * STREAK_TAIL) * streak.velocity * streak.len);
			const x0 = cx + Math.cos(streak.angle) * tail * maxR;
			const y0 = cy + Math.sin(streak.angle) * tail * maxR;
			const x1 = cx + Math.cos(streak.angle) * streak.radius * maxR;
			const y1 = cy + Math.sin(streak.angle) * streak.radius * maxR;
				// spectral palette (precomputed per ray); brightness grows with distance
			const add = Math.min(1, (0.3 + streak.radius * 1.1) * (0.5 + intensity * 0.9));
			ctx.strokeStyle = streak.color + add + ')';
			ctx.lineWidth = streak.width * (0.35 + streak.radius * 1.6) * streak.widthMul;
			ctx.beginPath();
			ctx.moveTo(x0, y0);
			ctx.lineTo(x1, y1);
			ctx.stroke();
		}
			// warm golden-white core + cool halo over the screen
		const coreR = maxR * (0.14 + intensity * 0.12);
		const warm = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
		warm.addColorStop(0, `rgba(255, 243, 205, ${0.55 * intensity})`);
		warm.addColorStop(0.35, `rgba(255, 205, 140, ${0.2 * intensity})`);
		warm.addColorStop(1, 'rgba(255, 205, 140, 0)');
		ctx.fillStyle = warm;
		ctx.fillRect(0, 0, w, h);
		const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR * 0.5);
		halo.addColorStop(0, `rgba(140, 190, 255, ${0.16 * intensity})`);
		halo.addColorStop(1, 'rgba(140, 190, 255, 0)');
		ctx.fillStyle = halo;
		ctx.fillRect(0, 0, w, h);
		ctx.globalCompositeOperation = 'source-over';
	}

	// Collisions

	function collisions() {
		// the boss takes damage only once its attack ('fight') starts
		const bossVulnerable = boss.phase === 'fight';
		for (const laser of lasers) {
			if (!laser.active) continue;
			const laserPos = laser.mesh.position;
			// reflected-laser hitbox 0.45: cannons fire 0.5 off-center, covers both return lines
			if (laser.reflected) {
				if (laserPos.z > -1.4 && laserPos.z < 1.6) {
					const dx = laserPos.x - ship.position.x;
					const dy = laserPos.y - ship.position.y;
					if (dx * dx + dy * dy < 0.45) {
						laser.active = false;
						laser.mesh.visible = false;
						damage();
					}
				}
				continue;
			}
			for (const enemy of allEnemies) {
				if (!enemy.alive) continue;
				if (enemy.kind === 'ghost' && ghostActive(enemy)) continue; // intangible
				const enemyPos = enemy.group.position;
				if (Math.abs(enemyPos.z - laserPos.z) > enemy.colRadius + 1.6) continue;
				const dx = enemyPos.x - laserPos.x;
				const dy = enemyPos.y - laserPos.y;
				if (dx * dx + dy * dy >= (enemy.colRadius + 0.4) * (enemy.colRadius + 0.4)) continue;
				if (enemy.kind === 'reflector' && enemy.shield > 0) {
					// bounce: the mirror returns the laser (and spends a shield)
					enemy.shield--;
					enemy.pulse = 1;
					laser.reflected = true;
					laser.mesh.material = matReflected;
					laserPos.z += 0.6; // push it off the mirror plane
					explosionAt(laserPos.x, laserPos.y, laserPos.z, false);
					break;
				}
				laser.active = false;
				laser.mesh.visible = false;
				if (enemy.shield > 0) {
					// the shield holds the hit without taking damage
					enemy.shield--;
					enemy.pulse = 1;
					explosionAt(laserPos.x, laserPos.y, laserPos.z, false);
					break;
				}
				enemy.hp -= TEST_SHIP_DAMAGE;
				// spinner slows per nucleus lost: core-only, it crawls
				if (enemy.kind === 'spinner' && enemy.hp > 0) enemy.vz *= 0.55;
				explosionAt(laserPos.x, laserPos.y, laserPos.z, false);
				if (enemy.hp <= 0) {
					// destruction: the ship bursts into its own yellow wireframe
					if (!spawnDebris(debrisPools, enemy.kind, enemyPos, enemy.group.rotation)) {
						explosionAt(enemyPos.x, enemyPos.y, enemyPos.z, true);
					}
					if (enemy.kind === 'mine') {
						// shrapnel ring crossing right around the ship
						ringShot(enemyPos.x, enemyPos.y, enemyPos.z, 6, 2.2, enemy.vz + 5, enemy.phase);
					}
					deactivate(enemy);
					score += enemy.pts;
					playSfx('destruccion', 0.3);
					if (score > hi && !testRun) {
						hi = score;
						newRecord = true;
						localStorage.setItem(HI_KEY, String(hi));
					}
				}
				break;
			}
			if (!laser.active && bossVulnerable) continue;
			// mirror-reflected lasers never hurt it
			if (laser.active && !laser.reflected && bossVulnerable) {
				const bossPos = boss.group.position;
				if (Math.abs(bossPos.z - laserPos.z) < 4.5) {
					const dx = bossPos.x - laserPos.x;
					const dy = bossPos.y - laserPos.y;
					if (dx * dx + dy * dy < 9.6) {
						laser.active = false;
						laser.mesh.visible = false;
						boss.hp -= TEST_SHIP_DAMAGE;
						bossBar = Math.max(0, boss.hp / boss.hpMax);
						explosionAt(laserPos.x, laserPos.y, laserPos.z, false);
						if (boss.hp <= 0 && boss.phase === 'fight') {
							boss.phase = 'dying';
							boss.deathT = 0;
							boss.nextAt = 0.1;
						}
					}
				}
			}
		}
		if (gameState !== 'playing') return;
		// forgiving hitbox, only the ship's core counts
		for (const enemy of allEnemies) {
			if (!enemy.alive) continue;
			if (enemy.kind === 'ghost' && ghostActive(enemy)) continue; // intangible
			const enemyPos = enemy.group.position;
			if (Math.abs(enemyPos.z) > 2.6) continue;
			const dx = enemyPos.x - ship.position.x;
			const dy = enemyPos.y - ship.position.y;
			if (dx * dx + dy * dy < (enemy.colRadius + 0.28) * (enemy.colRadius + 0.28)) {
					// ramming destroys it too: its own yellow wireframe bursts
					if (!spawnDebris(debrisPools, enemy.kind, enemyPos, enemy.group.rotation)) {
						explosionAt(enemyPos.x, enemyPos.y, enemyPos.z, true);
					}
					if (enemy.kind !== 'mine') deactivate(enemy);
					damage();
				}
		}
		// the boss never collides with the ship: only its bullets damage it
		// core-only hitbox
		for (const bullet of bullets) {
			if (!bullet.active) continue;
			const bulletPos = bullet.group.position;
			if (bulletPos.z < -1.4 || bulletPos.z > 1.6) continue;
			const dx = bulletPos.x - ship.position.x;
			const dy = bulletPos.y - ship.position.y;
			if (dx * dx + dy * dy < 0.2) {
				bullet.active = false;
				bullet.group.visible = false;
				damage();
			}
		}
	}

	onMount(() => {
		// portal to document.body: OSWindow's backdrop-filter would trap the "fixed" overlay
		document.body.appendChild(arcadeEl);

		// Base scene
		renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
		scene = new THREE.Scene();
		scene.background = new THREE.Color(0x04050d);
		scene.fog = new THREE.Fog(0x04050d, 55, 175);
		camera = new THREE.PerspectiveCamera(62, 4 / 3, 0.1, 400);
		camera.position.set(0, 2, 9);

		gridFloor = new THREE.GridHelper(360, 90, 0x1d4b74, 0x123452);
		gridFloor.position.y = -3.4;
		scene.add(gridFloor);
		gridCeiling = new THREE.GridHelper(360, 90, 0x3a2a6e, 0x241b4a);
		gridCeiling.position.y = 6.4;
		scene.add(gridCeiling);

		const createStarLayer = (
			n: number,
			factor: number,
			size: number,
			color: number,
			opacity: number
		): StarLayer => {
			const pos = new Float32Array(n * 3);
			for (let i = 0; i < n; i++) {
				pos[i * 3] = (Math.random() - 0.5) * 130;
				pos[i * 3 + 1] = -2 + Math.random() * 12;
				// uniform spread over the whole cycle: the sky never goes empty
				pos[i * 3 + 2] = STAR_EXIT_Z - STAR_DEPTH + Math.random() * STAR_DEPTH;
			}
			const geo = new THREE.BufferGeometry();
			geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
			const mat = new THREE.PointsMaterial({ color, size, sizeAttenuation: true, transparent: true, opacity });
			mat.userData.base = opacity; // the warp fades this down, then back
			starMats.push(mat);
			const dots = new THREE.Points(geo, mat);
			scene.add(dots);
			return { geo, factor };
		};
		layers = [
			createStarLayer(260, 0.6, 0.22, 0x7f97c9, 0.7),
			createStarLayer(200, 1.25, 0.34, 0xaec6ff, 0.95)
		];

		// Player ship
		// bright fuselage = hittable core; muted wings decorative (outside hitbox)
		matCore = new THREE.LineBasicMaterial({ color: 0x39ff14 });
		matWings = new THREE.LineBasicMaterial({ color: 0x1f7a10 });
		const playerBuilt = buildPlayer(matCore, matWings);
		ship = playerBuilt.group;
		engineGlow = playerBuilt.engineGlow;
		ship.position.set(0, -1, 0);
		scene.add(ship);

		// Enemy pools (vector templates + instances)
		const created = createEnemyPools(scene);
		pools = created.pools;
		allEnemies = created.all;
		debrisPools = createDebrisPools(scene);

		// Boss
		matBossCore = new THREE.LineBasicMaterial({ color: 0xff4f6d });
		bossGeos = [
			new THREE.EdgesGeometry(new THREE.OctahedronGeometry(2.5, 0)),
			new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.2, 0)),
			new THREE.EdgesGeometry(new THREE.BoxGeometry(3, 3, 3)),
			new THREE.EdgesGeometry(new THREE.TetrahedronGeometry(2.9, 0))
		];
		const core = new THREE.LineSegments(bossGeos[0], matBossCore);
		const ring = new THREE.LineLoop(
			circleGeo(3.7),
			new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85 })
		);
		const pods: THREE.LineSegments[] = [];
		for (let i = 0; i < 2; i++) {
			pods.push(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.55, 0)), new THREE.LineBasicMaterial({ color: 0xffffff })));
		}
		const bossGroup = new THREE.Group();
		bossGroup.add(core, ring, ...pods);
		bossGroup.visible = false;
		scene.add(bossGroup);
		boss = {
			group: bossGroup,
			core,
			ring,
			pods,
			phase: 'none',
			time: 0,
			hp: 1,
			hpMax: 1,
			idx: 1,
			tier: 0,
			weapons: [0, 3],
			patternIndex: 0,
			pattern: 0,
			patternT: 0,
			stepT: 0,
			ang: 0,
			ringAngle: 0,
			burstCount: 0,
			fx: 0.8,
			fy: 1.2,
			ax: 3.2,
			ay: 1.4,
			deathT: 0,
			nextAt: 0
		};

		// Lasers, bullets and explosions
		matLaser = new THREE.MeshBasicMaterial({ color: 0x7df9ff, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95 });
		matReflected = new THREE.MeshBasicMaterial({ color: 0xff5a5a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95 });
		const laserGeo = new THREE.BoxGeometry(0.09, 0.09, 2.6);
		for (let i = 0; i < 36; i++) {
			const mesh = new THREE.Mesh(laserGeo, matLaser);
			mesh.visible = false;
			scene.add(mesh);
			lasers.push({ mesh, active: false, reflected: false });
		}
		// very visible projectiles: light core + amber aura
		const bulletCoreGeo = new THREE.SphereGeometry(0.22, 8, 8);
		const bulletCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
		const auraGeo = new THREE.SphereGeometry(0.52, 8, 8);
		const auraMat = new THREE.MeshBasicMaterial({
			color: 0xff8a2a,
			transparent: true,
			opacity: 0.32,
			blending: THREE.AdditiveBlending,
			depthWrite: false
		});
		for (let i = 0; i < 96; i++) {
			const group = new THREE.Group();
			group.add(new THREE.Mesh(bulletCoreGeo, bulletCoreMat), new THREE.Mesh(auraGeo, auraMat));
			group.visible = false;
			scene.add(group);
			bullets.push({ group, active: false, vx: 0, vy: 0, vz: 0 });
		}
		const explosionGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.75, 0));
		for (let i = 0; i < 16; i++) {
			const mesh = new THREE.LineSegments(
				explosionGeo,
				new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 1 })
			);
			mesh.visible = false;
			scene.add(mesh);
			explosions.push({ mesh, active: false, t: 0, dur: 0.4 });
		}

		// Input, size and startup
		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);
		window.addEventListener('mouseup', onUp);
		const handleResize = () => {
			const w = wrapEl.clientWidth;
			const h = wrapEl.clientHeight;
			if (!w || !h) return;
			renderer.setSize(w, h, false);
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			streakCanvas.width = w;
			streakCanvas.height = h;
		};
		// ray pool: precomputed spectral colors (avoids GC churn), reborn forever
		streakCtx = streakCanvas.getContext('2d');
		for (let i = 0; i < STREAK_COUNT; i++) {
			const tone = Math.random();
			let col: string;
			let wMul: number;
			if (tone > 0.94) {
				col = 'hsla(205, 30%, 96%,'; // white core light
				wMul = 1.5;
			} else if (tone > 0.86) {
				col = 'hsla(322, 80%, 72%,'; // pink
				wMul = 1;
			} else if (tone > 0.74) {
				col = 'hsla(268, 78%, 70%,'; // violet
				wMul = 1;
			} else if (tone > 0.55) {
				col = 'hsla(187, 85%, 62%,'; // cyan
				wMul = 1;
			} else if (tone > 0.3) {
				col = 'hsla(199, 88%, 60%,'; // azure
				wMul = 1;
			} else {
				col = 'hsla(219, 88%, 56%,'; // deep blue
				wMul = 0.85;
			}
			streaks.push({
				angle: Math.random() * Math.PI * 2,
				radius: Math.random(),
				velocity: 0.25 + Math.random() * 0.75,
				color: col,
				widthMul: wMul,
				width: 0.6 + Math.random() * 2,
				// skewed roll: most rays stay modest, a few tear 3×+ longer
				len: STREAK_TEAR_MIN + Math.pow(Math.random(), STREAK_TEAR_BIAS) * (STREAK_TEAR_MAX - STREAK_TEAR_MIN)
			});
		}
		const ro = new ResizeObserver(handleResize);
		ro.observe(wrapEl);
		handleResize();

		last = performance.now();
		raf = requestAnimationFrame(loop);

		return () => {
			// overlay lives on document.body: remove it by hand
			arcadeEl.remove();
			disposeAudio();
			cancelAnimationFrame(raf);
			ro.disconnect();
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('mouseup', onUp);
			scene.traverse((node) => {
				const m = node as THREE.Mesh;
				m.geometry?.dispose?.();
				const mat = m.material as THREE.Material | THREE.Material[] | undefined;
				if (Array.isArray(mat)) mat.forEach((material) => material.dispose());
				else mat?.dispose?.();
			});
			renderer.dispose();
		};
	});
</script>

<!-- Fullscreen over the system, ESC exits; moved to document.body in onMount -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="arcade"
	bind:this={arcadeEl}
	role="application"
	aria-label={strings.game.start.title}
	onmousedown={onDown}
	oncontextmenu={(event) => {
		// inside the game no menus: neither the system one nor the native one
		event.preventDefault();
		event.stopPropagation();
	}}
>
	<!-- 4:3 stage with black bars on the sides, like on a CRT -->
	<div class="escenario" bind:this={wrapEl}>
		<canvas bind:this={canvasEl}></canvas>
		<!-- hyperspace streaks: 2D layer over the 3D stage, under the HUD -->
		<canvas class="streaks" bind:this={streakCanvas}></canvas>
		<div class="scan"></div>
		<div class="vineta"></div>

		<!-- HUD -->
		<div class="hud">
			<div class="row top">
				<span class="caja">
					<span class="lbl">{strings.game.hud.score}</span>
					<span class="val">{String(score).padStart(6, '0')}</span>
				</span>
				<span class="caja">
					<span class="lbl">{strings.game.hud.hi}</span>
					<span class="val">{String(hi).padStart(6, '0')}</span>
				</span>
			</div>
			{#if bossBar > 0}
				<div class="boss-hud">
					<div class="boss-hud-bar">
						<div class="boss-hud-vida" style:width="{bossBar * 100}%"></div>
					</div>
				</div>
			{/if}
			<div class="row bottom">
				<span class="caja">
					<span class="lbl">{strings.game.hud.shield}</span>
					{#each [0, 1, 2] as i (i)}
						<i class="led" class:off={i >= shield}></i>
					{/each}
				</span>
				{#if autoFiring}
					<span class="caja auto">AUTO</span>
				{/if}
				<span class="caja">{strings.game.hud.wave(String(wave))}</span>
			</div>
		</div>

		{#if hitFlash}
			{#key hitFlash}<div class="hitflash"></div>{/key}
		{/if}
		{#if waveBanner}
			{#key waveBanner}<div class="wave-banner">{strings.game.hud.wave(String(waveBanner))}</div>{/key}
		{/if}
		{#if warningBanner}
			{#key warningBanner}<div class="notice-boss">{strings.game.warning}</div>{/key}
		{/if}

		{#if gameState === 'attract'}
			<div class="overlay">
				<p class="title">{strings.game.start.title}</p>
				<p class="sub">{strings.game.start.subtitle}</p>
				<p class="controles">{strings.game.start.controls}</p>
				<p class="pulsa">{strings.game.start.press}</p>
			</div>
		{:else if gameState === 'paused'}
			<div class="overlay compacto">
				<p class="title medio">{strings.game.paused}</p>
			</div>
		{:else if gameState === 'victory'}
			{#if warpFlash > 0}
				{#key warpFlash}<div class="warpflash"></div>{/key}
			{/if}
			{#if victoryT >= VICTORY_END}
				<div class="overlay limpia">
					<p class="title victoria">{strings.game.victory.title}</p>
					<p class="sub">{strings.game.victory.sub}</p>
					<p class="final">{strings.game.over.final(String(score))}</p>
					<p class="mejor">{strings.game.over.best(String(hi))}</p>
					{#if newRecord}
						<p class="record">{strings.game.over.newHi}</p>
					{/if}
					<button class="btn btn-primary" onclick={startGame}>{strings.game.over.restart}</button>
				</div>
			{/if}
		{:else if gameState === 'over'}
			<div class="overlay">
				<p class="title">{strings.game.over.title}</p>
				<p class="final">{strings.game.over.final(String(score))}</p>
				<p class="mejor">{strings.game.over.best(String(hi))}</p>
				{#if newRecord}
					<p class="record">{strings.game.over.newHi}</p>
				{/if}
				<button class="btn btn-primary" onclick={startGame}>{strings.game.over.restart}</button>
			</div>
		{/if}
	</div>
</div>

<style>
	.arcade {
		position: fixed;
		inset: 0;
		z-index: 3000; /* above the whole system; the own cursor (10000) stays on top */
		background: #000;
		display: grid;
		place-items: center;
	}

	/* 4:3 with black side bars; max width = height * 4/3 */
	.escenario {
		position: relative;
		aspect-ratio: 4 / 3;
		width: min(100vw, calc(100vh * 4 / 3));
		overflow: hidden;
		background: #04050d;
		border-radius: 10px;
		box-shadow:
			inset 0 0 90px rgba(0, 0, 0, 0.75),
			0 0 40px rgba(0, 0, 0, 0.9);
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}

	/* above the 3D stage, below the HUD; screen blending merges the glow */
	.streaks {
		opacity: 0;
		mix-blend-mode: screen;
	}

	/* CRT layers: scanlines + vignette, above the 3D, below the HUD */
	.scan {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: repeating-linear-gradient(
			0deg,
			rgba(3, 7, 13, 0.24) 0 1px,
			transparent 1px 3px
		);
	}

	.vineta {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: radial-gradient(ellipse at center, transparent 56%, rgba(0, 0, 0, 0.55) 100%);
	}

	.hud {
		position: absolute;
		inset: 0;
		pointer-events: none;
		font-family: var(--font-mono);
		color: #bfe9ff;
		text-shadow: 0 0 6px rgba(109, 242, 255, 0.55);
	}

	.row {
		position: absolute;
		left: 1.4%;
		right: 1.4%;
		display: flex;
		justify-content: space-between;
		gap: 10px;
	}

	.row.top {
		top: 1.6%;
		font-size: clamp(11px, 1.9vh, 22px);
	}

	.row.bottom {
		bottom: 1.8%;
		font-size: clamp(11px, 1.9vh, 22px);
	}

	.caja {
		display: inline-flex;
		align-items: center;
		gap: 0.6em;
	}

	.lbl {
		font-size: 0.82em;
		letter-spacing: 0.18em;
		color: #6fb6d8;
	}

	.val {
		color: #eafcff;
	}

	.led {
		width: clamp(8px, 1.5vh, 16px);
		height: clamp(8px, 1.5vh, 16px);
		border-radius: 50%;
		background: #6df2ff;
		box-shadow: 0 0 7px rgba(109, 242, 255, 0.9);
	}

	.led.off {
		background: #23313f;
		box-shadow: none;
	}

	/* auto-fire indicator: green like the ship core */
	.caja.auto {
		color: #39ff14;
		text-shadow: 0 0 8px rgba(57, 255, 20, 0.8);
		letter-spacing: 0.16em;
	}

	.boss-hud {
		position: absolute;
		top: 5.2%;
		left: 50%;
		transform: translateX(-50%);
		width: 46%;
	}

	.boss-hud-bar {
		height: clamp(6px, 1.3vh, 14px);
		background: rgba(20, 8, 14, 0.8);
		border: 1px solid #ff4f6d;
		box-shadow: 0 0 10px rgba(255, 79, 109, 0.45);
	}

	.boss-hud-vida {
		height: 100%;
		background: linear-gradient(90deg, #ff4f6d, #ff9d5c);
		box-shadow: 0 0 8px rgba(255, 79, 109, 0.8);
	}

	.hitflash {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: radial-gradient(circle at 50% 55%, rgba(255, 60, 70, 0.4), transparent 68%);
		animation: hitfade 0.5s ease-out forwards;
	}

	@keyframes hitfade {
		from {
			opacity: 1;
		}

		to {
			opacity: 0;
		}
	}

	.wave-banner {
		position: absolute;
		top: 17%;
		left: 0;
		right: 0;
		text-align: center;
		pointer-events: none;
		font-family: var(--font-display);
		font-weight: 900;
		font-size: clamp(1.3rem, 4.6vh, 3rem);
		letter-spacing: 0.14em;
		color: #ffd166;
		text-shadow: -2px 0 #35e0e8, 2px 0 #ff6ad5, 0 0 22px rgba(255, 209, 102, 0.45);
		animation: wavein 1.7s ease-out forwards;
	}

	@keyframes wavein {
		0% {
			opacity: 0;
			transform: scale(1.25);
		}

		18% {
			opacity: 1;
			transform: scale(1);
		}

		72% {
			opacity: 1;
		}

		100% {
			opacity: 0;
		}
	}

	.notice-boss {
		position: absolute;
		top: 30%;
		left: 0;
		right: 0;
		text-align: center;
		pointer-events: none;
		font-family: var(--font-display);
		font-weight: 900;
		font-size: clamp(1.6rem, 6vh, 3.6rem);
		letter-spacing: 0.22em;
		color: #ff4f6d;
		text-shadow: 0 0 26px rgba(255, 79, 109, 0.8), -2px 0 #3a0a14, 2px 0 #3a0a14;
		animation: warningflash 1.7s steps(2) forwards;
	}

	@keyframes warningflash {
		0% {
			opacity: 1;
			transform: scale(1.15);
		}

		25% {
			opacity: 0.25;
		}

		50% {
			opacity: 1;
		}

		75% {
			opacity: 0.25;
		}

		90% {
			opacity: 1;
		}

		100% {
			opacity: 0;
		}
	}

	.overlay {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1.6vh;
		text-align: center;
		background: rgba(4, 6, 16, 0.72);
		backdrop-filter: blur(3px);
		font-family: var(--font-mono);
		color: #bfe9ff;
		padding: 20px;
	}

	.title {
		margin: 0;
		font-family: var(--font-display);
		font-weight: 900;
		font-size: clamp(1.6rem, 6.4vh, 4rem);
		letter-spacing: 0.05em;
		color: #fff;
		text-shadow: -3px 0 #35e0e8, 3px 0 #ff6ad5, 0 0 28px rgba(255, 110, 213, 0.5);
	}

	/* victory panel never covers the warp: no backdrop, no blur */
	.overlay.limpia {
		background: transparent;
		backdrop-filter: none;
	}

	.overlay.limpia .sub,
	.overlay.limpia .final,
	.overlay.limpia .mejor {
		text-shadow: 0 0 6px rgba(2, 6, 18, 0.9), 0 0 14px rgba(2, 6, 18, 0.7);
	}

	.title.medio {
		font-size: clamp(1.1rem, 3.4vh, 2rem);
	}

	.sub {
		margin: 0;
		font-size: clamp(10px, 1.6vh, 16px);
		letter-spacing: 0.22em;
		text-transform: uppercase;
		color: #6fb6d8;
	}

	.controles {
		margin: 1.6vh 0 0;
		font-size: clamp(10px, 1.7vh, 17px);
		color: #8fb6cc;
	}

	.pulsa {
		margin: 0.6vh 0 0;
		font-size: clamp(11px, 1.8vh, 18px);
		font-weight: 700;
		letter-spacing: 0.14em;
		color: #ffd166;
		animation: pulso 1.6s steps(2) infinite;
	}

	@keyframes pulso {
		50% {
			opacity: 0.35;
		}
	}

	.final {
		margin: 0.6vh 0 0;
		font-size: clamp(13px, 2.2vh, 22px);
		color: #eafcff;
	}

	.mejor {
		margin: 0;
		font-size: clamp(10px, 1.6vh, 16px);
		color: #6fb6d8;
	}

	.record {
		margin: 0;
		font-size: clamp(11px, 1.8vh, 18px);
		font-weight: 700;
		letter-spacing: 0.16em;
		color: #ffd166;
		text-shadow: 0 0 12px rgba(255, 209, 102, 0.6);
	}

	/* victory: the golden version of the big title */
	.title.victoria {
		color: #ffd166;
		text-shadow:
			-3px 0 #35e0e8,
			3px 0 #ff6ad5,
			0 0 34px rgba(255, 209, 102, 0.65);
	}

	/* white-out when the ship crosses into light speed */
	.warpflash {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: radial-gradient(
			circle at 50% 50%,
			rgba(255, 255, 255, 0.95),
			rgba(170, 205, 255, 0.45) 55%,
			transparent 82%
		);
		animation: warpfade 0.9s ease-out forwards;
	}

	@keyframes warpfade {
		from {
			opacity: 1;
		}

		to {
			opacity: 0;
		}
	}
</style>
