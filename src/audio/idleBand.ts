export interface IdleBand {
  rpmMin: number;
  rpmMax: number;
}

export const DEFAULT_IDLE_RPM_MIN = 700;
export const DEFAULT_IDLE_RPM_MAX = 900;

export const IDLE_PREF_REFRESH_MS = 400;

export function clampIdleBand(rpmMin: number, rpmMax: number): IdleBand {
  let min = Number.isFinite(rpmMin) ? rpmMin : DEFAULT_IDLE_RPM_MIN;
  let max = Number.isFinite(rpmMax) ? rpmMax : DEFAULT_IDLE_RPM_MAX;
  min = Math.min(2000, Math.max(400, min));
  max = Math.min(2500, Math.max(400, max));
  if (max < min) max = min;
  return { rpmMin: min, rpmMax: max };
}

export const DEFAULT_IDLE_BAND: IdleBand = clampIdleBand(
  DEFAULT_IDLE_RPM_MIN,
  DEFAULT_IDLE_RPM_MAX,
);

/** Crankshaft Hz approx — docs: idleHz ≈ idleRpm / 60. */
export function idleRpmToHz(rpm: number): number {
  return rpm / 60;
}

/**
 * ICE 4-stroke aggregate firing fundamental from engine RPM.
 * fund ≈ N·rpm/120 → matches EngineSynthImpl worklet rpm back-calc.
 */
export function iceFiringHzFromRpm(engineRpm: number, cylinders: number): number {
  const cyl = Math.max(4, Number.isFinite(cylinders) ? cylinders : 8);
  return (engineRpm * cyl) / 120;
}

let reader:()=>IdleBand=()=>({...DEFAULT_IDLE_BAND});
export function supplyIdleBand(read:()=>IdleBand){reader=read}
export function readIdleBandFromStorage():IdleBand{return reader()}

/**
 * How strongly we are in the "true idle" region (speed≈0, throttle low).
 * 1 = fully idle, 0 = driving.
 */
export function idleGate(speed: number, throttle: number, rpmNorm: number): number {
  const s = Math.max(0, speed) / 0.06;
  const t = Math.max(0, throttle) / 0.2;
  const r = Math.max(0, rpmNorm) / 0.12;
  return Math.min(1, Math.max(0, 1 - Math.max(s, t, r)));
}

/**
 * Living jitter 0..1 from random-walk pitch (~±0.05) — fills toward idleRpmMax.
 */
export function idleJitter01(livePitch: number): number {
  return Math.min(1, Math.max(0, 0.5 + livePitch * 12));
}
