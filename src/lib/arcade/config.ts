/** AT://arcade, every tunable of the game, so balance tweaks never touch the loop. */
import type { EnemyKind } from './types';
import { staticUrl } from '#lib/paths';

/** Seconds of each normal wave (boss waves last until the boss dies). */
export const SECONDS_PER_WAVE = 20;

/** The ship, enemies and every bullet crossing clamp to this zone. */
export const LIM_X = 8;
export const LIM_Y_MIN = -2.3;
export const LIM_Y_MAX = 2.7;

/** Star recycling: wrap depth and the z where a star comes back. */
export const STAR_DEPTH = 210;
export const STAR_EXIT_Z = 10;

/** Persistent high score (localStorage). */
export const HI_KEY = 'at-arcade-hi';

/** Test knobs. TEST_START_WAVE > 1 never writes the high score; TEST_GOD_MODE 1 = intangible ship. */
export const TEST_START_WAVE = 1;
export const TEST_GOD_MODE: number = 0;
export const TEST_SHIP_DAMAGE: number = 1;

/** Speed and quantity tuning. enemySpeedFactor(wave) multiplies every ship's vz;
 *  spawn interval = max(FLOOR, BASE - wave*GROWTH) / QUANTITY_RATIO. */
export const ENEMY_SPEED_RATIO = 1;
export const ENEMY_SPEED_WAVE_GROWTH = 0;
export const ENEMY_SPEED_CAP = Infinity; // cap of the factor (Infinity = no cap)
export const ENEMY_SPAWN_BASE = 1.35;
export const ENEMY_SPAWN_GROWTH = 0.09;
export const ENEMY_SPAWN_FLOOR = 0.32;
export const ENEMY_QUANTITY_RATIO = 1;

export function enemySpeedFactor(wave: number): number {
	return Math.min(ENEMY_SPEED_CAP, ENEMY_SPEED_RATIO * (1 + (wave - 1) * ENEMY_SPEED_WAVE_GROWTH));
}

/** Wave-linked tuning: growing formulas split into BASE + per-wave GROWTH (defaults keep the old behavior). */

// corridor + grid + stars: endless Tetris acceleration; each growth has a CAP (Infinity = endless)
export const WORLD_SPEED_BASE = 18;
export const WORLD_SPEED_WAVE_GROWTH = 2.2;
export const WORLD_SPEED_CAP = Infinity;
// grid must stay readable: past ~10 cells/s aliasing makes the lines look frozen
export const GRID_MAX_SPEED = 40;

// boss health: (BASE + (boss-1) * WAVE_GROWTH) * MULT, capped
export const BOSS_HP_BASE = 26;
export const BOSS_HP_WAVE_GROWTH = 15;
export const BOSS_HP_MULT = 3;
export const BOSS_HP_CAP = 540;

// boss fire: its bullet speed and how often it switches patterns
export const BOSS_BULLET_BASE = 22;
export const BOSS_BULLET_WAVE_GROWTH = 0.8;
export const BOSS_BULLET_CAP = 40; // readability cap
export const BOSS_PATTERN_TIME_BASE = 3.4;
export const BOSS_PATTERN_TIME_GROWTH = 0.15; // per boss number
export const BOSS_PATTERN_TIER_PENALTY = 0.2; // extra per repeat tier
export const BOSS_PATTERN_TIME_FLOOR = 1.6;

// block aimed-shot cadence: max(FLOOR, BASE - wave * GROWTH)
export const BLOCK_FIRE_BASE = 1.9;
export const BLOCK_FIRE_WAVE_GROWTH = 0.05;
export const BLOCK_FIRE_FLOOR = 1.2;

// boss score loot: BASE + (boss-1) * GROWTH
export const BOSS_LOOT_BASE = 1000;
export const BOSS_LOOT_WAVE_GROWTH = 500;
export const BOSS_LOOT_CAP = Infinity;

/** Per-kind approach speed: vz = min(cap, base + wave*growth), then enemySpeedFactor
 *  scales the table. The baked growth keeps ships ramping at wave 99 even with
 *  ENEMY_SPEED_WAVE_GROWTH = 0; cap Infinity lets the growth run free. */
export const ENEMY_SPEEDS: Record<
	EnemyKind,
	{ base: number; growth: number; cap: number }
> = {
	dart: { base: 26, growth: 1.4, cap: Infinity },
	weaver: { base: 30, growth: 1.6, cap: Infinity },
	block: { base: 13, growth: 0.6, cap: Infinity },
	ring: { base: 18, growth: 0.6, cap: Infinity },
	hunter: { base: 22, growth: 1.1, cap: Infinity },
	diver: { base: 30, growth: 1.1, cap: Infinity },
	spinner: { base: 24, growth: 1.1, cap: Infinity },
	mine: { base: 9, growth: 0.2, cap: Infinity },
	gunship: { base: 16, growth: 0.1, cap: Infinity },
	ghost: { base: 24, growth: 1.1, cap: Infinity },
	reflector: { base: 14, growth: 0.6, cap: Infinity },
	kamikaze: { base: 18, growth: 0.6, cap: Infinity }
};
// the kamikaze's hunting speed = ~1/3 of this entry, capped below the ship's 13

// wave-growing speeds outside the table: the diver's dash, the gunship's retreat
export const DIVER_DASH_BASE = 5;
export const DIVER_DASH_WAVE_GROWTH = 0.4;
export const DIVER_DASH_CAP = Infinity;
export const GUNSHIP_RETREAT_BASE = 26;
export const GUNSHIP_RETREAT_WAVE_GROWTH = 0.4;
export const GUNSHIP_RETREAT_CAP = Infinity;

/** Bullet speed: every projectile is multiplied by bulletSpeedFactor(wave).
 *  RATIO = global multiplier, WAVE_GROWTH = extra fraction per wave (0.01 = +1%/wave). */
export const BULLET_SPEED_RATIO = 1;
export const BULLET_WAVE_GROWTH = 0.01;
export const BULLET_SPEED_CAP = Infinity; // cap of the factor (Infinity = no cap)

export function bulletSpeedFactor(wave: number): number {
	return Math.min(BULLET_SPEED_CAP, BULLET_SPEED_RATIO * (1 + (wave - 1) * BULLET_WAVE_GROWTH));
}

/** Victory: FINAL_WAVE ends the run with a light-speed warp (speed ramps to
 *  VICTORY_MAX_SPEED, FOV widens), then the panel after VICTORY_END. */
export const FINAL_WAVE = 100;
export const VICTORY_WARP_TIME = 4;
export const VICTORY_END = 4.6;
export const VICTORY_MAX_SPEED = 600;

/** Victory warp streaks: COUNT ray density, speed global multiplier,
 *  TAIL trail stretch, TEAR_MIN/MAX spread, TEAR_BIAS >1 = fewer long rips. */
export const STREAK_COUNT = 4000;
export const STREAK_SPEED = 2;
export const STREAK_TAIL = 1.5;
export const STREAK_TEAR_MIN = 1.5;
export const STREAK_TEAR_MAX = 20;
export const STREAK_TEAR_BIAS = 5;

/** Music and sfx live in static/arcade with these names; a missing file stays silent. */
export const AUDIO_DIR = staticUrl('/arcade/');
export const AUDIO_FILES = {
	musica: 'musica.wav',
	laser: 'laser.wav',
	destruccion: 'destruccion.wav',
	muerte: 'muerte.wav'
} as const;

export type AudioName = keyof typeof AUDIO_FILES;
export type SfxName = Exclude<AudioName, 'musica'>;
