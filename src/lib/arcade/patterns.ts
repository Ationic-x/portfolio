/** Boss attack patterns, shared by the game and the bestiary viewer. A shot is
 *  defined by where it crosses the ship plane: the game turns that into a velocity.
 *  Weapons: 0 fan · 1 ring · 2 spiral · 3 volley · 4 double spiral · 5 gap wall · 6 flower · 7 rain · 8 cross */
import { BOSS_BULLET_BASE, BOSS_BULLET_CAP, BOSS_BULLET_WAVE_GROWTH, LIM_X, LIM_Y_MAX, LIM_Y_MIN } from './config';
import { randBetween } from './utils';

export interface PatternState {
	ang: number; // turning angle of the rotating patterns
	ringAngle: number; // where the next ring opens
	burstCount: number; // shots fired of the current volley burst
	time: number; // seconds since the fight (or the demo) started
}

export interface PatternContext {
	idx: number; // boss number, 1-based
	tier: number; // repeat tier past boss 20
	shipX: number;
	shipY: number;
	clock: number; // global time: the gap wall sweeps with it
	haste: number; // pace multiplier (the lower its health, the faster it shoots)
}

export interface PatternShot {
	cx: number; // crossing point on the ship plane
	cy: number;
	vz: number;
}

/** One trigger of a weapon: advances `state` and returns the shots plus the pause before the next one. */
export function firePatternStep(
	weapon: number,
	state: PatternState,
	ctx: PatternContext
): { shots: PatternShot[]; stepT: number } {
	const { idx, tier, shipX, shipY, haste } = ctx;
	// boss bullet speed: grows with its index (readability cap)
	const bulletSpeed = Math.min(BOSS_BULLET_CAP, BOSS_BULLET_BASE + idx * BOSS_BULLET_WAVE_GROWTH);
	const shots: PatternShot[] = [];
	const shot = (cx: number, cy: number, vz: number) => shots.push({ cx, cy, vz });
	let stepT = 0;
	switch (weapon) {
		case 0: {
			// fan: spread over the ship's zone, dodge between the bullets
			const count = 4 + tier + Math.floor(Math.min(10, idx) / 2);
			for (let i = 0; i < count; i++) shot(shipX + (i - (count - 1) / 2) * 1.5, shipY, bulletSpeed);
			stepT = Math.max(0.45, 0.85 - tier * 0.08) * haste;
			break;
		}
		case 1: {
			// ring: cross around the ship, slip through a gap
			const count = 12 + tier * 4 + Math.min(12, idx);
			const radius = 2.4 + Math.min(3.6, idx * 0.3);
			for (let i = 0; i < count; i++) {
				const angle = (i / count) * Math.PI * 2 + state.ringAngle;
				shot(shipX + Math.cos(angle) * radius, shipY + Math.sin(angle) * radius * 0.8, bulletSpeed * 0.9);
			}
			state.ringAngle += 0.35;
			stepT = Math.max(0.8, 1.5 - tier * 0.12) * haste;
			break;
		}
		case 2: {
			// spiral: arm sweeps around the ship in cycles
			state.ang += 0.42;
			const radius = 1.2 + ((state.time * 1.6) % 5.2);
			shot(
				shipX + Math.cos(state.ang) * radius,
				shipY + Math.sin(state.ang) * radius * 0.75,
				bulletSpeed
			);
			stepT = Math.max(0.055, 0.085 - tier * 0.006) * haste;
			break;
		}
		case 3: {
			// fast volley: crosses where the ship is now, dodge after the shot
			shot(shipX, shipY, 30);
			state.burstCount++;
			if (state.burstCount >= 3 + tier + Math.min(6, idx)) {
				stepT = 1.1 * haste;
				state.burstCount = 0;
			} else {
				stepT = Math.max(0.09, 0.13 - tier * 0.01);
			}
			break;
		}
		case 4: {
			// double spiral: two opposite arms around the ship
			state.ang += 0.42;
			const radius = 1.2 + ((state.time * 1.4) % 5.2);
			shot(
				shipX + Math.cos(state.ang) * radius,
				shipY + Math.sin(state.ang) * radius * 0.75,
				bulletSpeed
			);
			shot(
				shipX - Math.cos(state.ang) * radius,
				shipY - Math.sin(state.ang) * radius * 0.75,
				bulletSpeed
			);
			stepT = Math.max(0.07, 0.1 - tier * 0.007) * haste;
			break;
		}
		case 5: {
			// wall: the only way through is the sweeping gap
			const gap = Math.sin(ctx.clock * 0.7) * 5;
			for (let i = 0; i < 12; i++) {
				const cx = i * 1.45 - 7.25;
				if (Math.abs(cx - gap) < 1.4) continue;
				shot(cx, shipY, bulletSpeed);
			}
			stepT = Math.max(0.7, 1.6 - tier * 0.14) * haste;
			break;
		}
		case 6: {
			// flower: symmetric petals opening and closing around the ship
			state.ang += 0.5;
			const radius = 1.5 + ((state.time * 1.2) % 4.5);
			shot(
				shipX + Math.cos(state.ang) * radius,
				shipY + Math.sin(state.ang) * radius * 0.75,
				bulletSpeed * 0.9
			);
			shot(
				shipX + Math.cos(-state.ang) * radius,
				shipY + Math.sin(-state.ang) * radius * 0.75,
				bulletSpeed * 0.9
			);
			stepT = Math.max(0.07, 0.1 - tier * 0.007) * haste;
			break;
		}
		case 7: {
			// rain: random crossings, no safe spot, only moving dodges
			const count = 5 + tier * 2;
			for (let i = 0; i < count; i++) {
				shot(
					randBetween(-LIM_X, LIM_X),
					randBetween(LIM_Y_MIN, LIM_Y_MAX),
					bulletSpeed * (0.75 + Math.random() * 0.4)
				);
			}
			stepT = Math.max(0.35, 0.55 - tier * 0.05) * haste;
			break;
		}
		case 8: {
			// spinning cross: rotating arms that sweep over the ship
			const arms = 4 + tier;
			state.ang += 0.3;
			for (let k = 0; k < arms; k++) {
				const angle = state.ang + (k / arms) * Math.PI * 2;
				shot(
					shipX + Math.cos(angle) * 2.6,
					shipY + Math.sin(angle) * 2.6 * 0.75,
					bulletSpeed
				);
			}
			stepT = Math.max(0.3, 0.55 - tier * 0.05) * haste;
			break;
		}
	}
	return { shots, stepT };
}
