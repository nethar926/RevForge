import {storageKey} from './storageKey';
import {supplyIdleBand,clampIdleBand,DEFAULT_IDLE_BAND,DEFAULT_IDLE_RPM_MIN,DEFAULT_IDLE_RPM_MAX,type IdleBand} from '../audio/idleBand';
const MIRROR_MIN = storageKey('revforge.dynamics.idleRpmMin');
const MIRROR_MAX = storageKey('revforge.dynamics.idleRpmMax');
const UI_BLOB = storageKey('drivesynth.ui.v1');

function readNumber(raw: string | null | undefined): number | undefined {
  if (raw == null || raw === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * SSR / no-window → defaults. Prefers dedicated mirrors; falls back to ui blob.
 */
export function readIdleBandFromStorage(): IdleBand {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_IDLE_BAND };

    let min = readNumber(localStorage.getItem(MIRROR_MIN));
    let max = readNumber(localStorage.getItem(MIRROR_MAX));

    if (min === undefined || max === undefined) {
      const blob = localStorage.getItem(UI_BLOB);
      if (blob) {
        try {
          const parsed = JSON.parse(blob) as { idleRpmMin?: unknown; idleRpmMax?: unknown };
          if (min === undefined) min = readNumber(String(parsed.idleRpmMin ?? ''));
          if (max === undefined) max = readNumber(String(parsed.idleRpmMax ?? ''));
        } catch {
          /* ignore bad blob */
        }
      }
    }

    return clampIdleBand(
      min ?? DEFAULT_IDLE_RPM_MIN,
      max ?? DEFAULT_IDLE_RPM_MAX,
    );
  } catch {
    return { ...DEFAULT_IDLE_BAND };
  }
}


supplyIdleBand(readIdleBandFromStorage);
