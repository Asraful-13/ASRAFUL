import type { Language, MedicineDayPart } from '../types/models';
import { localizeDigits } from './format';

const STORAGE_KEY = 'itika-parvin-med-alarms-v1';

export const DAY_PARTS: MedicineDayPart[] = [
  'morning',
  'noon',
  'afternoon',
  'evening',
  'night',
];

export const DAY_PART_LABELS: Record<Language, Record<MedicineDayPart, string>> = {
  en: {
    morning: 'Morning',
    noon: 'Noon',
    afternoon: 'Afternoon',
    evening: 'Evening',
    night: 'Night',
  },
  bn: {
    morning: 'সকাল',
    noon: 'দুপুর',
    afternoon: 'বিকাল',
    evening: 'সন্ধ্যা',
    night: 'রাত',
  },
};

export function getDayPartDefaults(part: MedicineDayPart): {
  hour12: number;
  minute: number;
  meridiem: 'AM' | 'PM';
} {
  switch (part) {
    case 'morning':
      return { hour12: 8, minute: 0, meridiem: 'AM' };
    case 'noon':
      return { hour12: 1, minute: 0, meridiem: 'PM' };
    case 'afternoon':
      return { hour12: 4, minute: 30, meridiem: 'PM' };
    case 'evening':
      return { hour12: 6, minute: 30, meridiem: 'PM' };
    case 'night':
      return { hour12: 9, minute: 30, meridiem: 'PM' };
  }
}

export function inferDayPartFromHour24(hour24: number): MedicineDayPart {
  if (hour24 < 5) return 'night';
  if (hour24 < 12) return 'morning';
  if (hour24 < 15) return 'noon';
  if (hour24 < 18) return 'afternoon';
  if (hour24 < 20) return 'evening';
  return 'night';
}

export function getCurrentTimeHHMM(date: Date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function to24hTime(
  hour12: number,
  minute: number,
  meridiem: 'AM' | 'PM'
): string {
  const h = Math.max(1, Math.min(12, Math.floor(hour12)));
  const m = Math.max(0, Math.min(59, Math.floor(minute)));
  let h24 = h % 12;
  if (meridiem === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(
  hhmm: string,
  lang: Language,
  dayPartOverride?: MedicineDayPart
): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
  const [rawH, rawM] = hhmm.split(':').map(Number);
  const isPm = rawH >= 12;
  const meridiem = isPm ? 'PM' : 'AM';
  const h12 = rawH % 12 === 0 ? 12 : rawH % 12;
  const mm = String(rawM).padStart(2, '0');
  const timeText = localizeDigits(`${h12}:${mm}`, lang);
  const part = dayPartOverride ?? inferDayPartFromHour24(rawH);
  const periodLabel = DAY_PART_LABELS[lang][part];
  return `${periodLabel} ${timeText} ${meridiem}`;
}

function readTriggeredMap(): Record<string, true> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, true>) : {};
  } catch {
    return {};
  }
}

function makeKey(dateIso: string, medicineId: string, time: string): string {
  return `${dateIso}__${medicineId}__${time}`;
}

export function wasMedicineAlarmTriggered(
  dateIso: string,
  medicineId: string,
  time: string
): boolean {
  const map = readTriggeredMap();
  return !!map[makeKey(dateIso, medicineId, time)];
}

export function markMedicineAlarmTriggered(
  dateIso: string,
  medicineId: string,
  time: string
): void {
  try {
    const prev = readTriggeredMap();
    const next: Record<string, true> = {};
    // Keep only entries for today so localStorage stays tiny forever
    const prefix = `${dateIso}__`;
    for (const key of Object.keys(prev)) {
      if (key.startsWith(prefix)) {
        next[key] = true;
      }
    }
    next[makeKey(dateIso, medicineId, time)] = true;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/private mode errors
  }
}

export interface AlarmSoundHandle {
  stop: () => void;
}

/**
 * Plays a pleasant repeating triple chime using Web Audio API (100% offline).
 * Safe against autoplay restrictions and cleans up AudioContext on stop().
 */
export function playMedicineAlarmSound(): AlarmSoundHandle {
  let stopped = false;
  let intervalId: number | null = null;
  let ctx: AudioContext | null = null;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { stop: () => undefined };
    }
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }

    const playChimeBurst = () => {
      if (stopped || !ctx || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => undefined);
      }
      const notes = [587.33, 783.99, 1046.5]; // D5 -> G5 -> C6 warm chime
      const startBase = ctx.currentTime + 0.02;

      notes.forEach((freq, idx) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startBase + idx * 0.22);

        gain.gain.setValueAtTime(0.0001, startBase + idx * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.28, startBase + idx * 0.22 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, startBase + idx * 0.22 + 0.42);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startBase + idx * 0.22);
        osc.stop(startBase + idx * 0.22 + 0.45);
      });
    };

    playChimeBurst();
    intervalId = window.setInterval(playChimeBurst, 2200);
  } catch {
    // Gracefully fail silently if audio hardware is unavailable
  }

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      if (ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => undefined);
      }
      ctx = null;
    },
  };
}
