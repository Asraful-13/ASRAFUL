import type { PeriodEntry } from '../types/models';

export type CyclePhase = 'menstruation' | 'follicular' | 'ovulation' | 'luteal';

export const PHASE_COLORS: Record<
  CyclePhase,
  { stroke: string; softBg: string; text: string; border: string }
> = {
  menstruation: {
    stroke: '#7E4A9E',
    softBg: '#F3ECF8',
    text: '#5B2F78',
    border: '#B891D0',
  },
  follicular: {
    stroke: '#3F8A3A',
    softBg: '#EAF4E9',
    text: '#286024',
    border: '#9AC996',
  },
  ovulation: {
    stroke: '#2E86B5',
    softBg: '#E6F3FA',
    text: '#1B5A7C',
    border: '#8CC3E0',
  },
  luteal: {
    stroke: '#C67B5A',
    softBg: '#FBEFE9',
    text: '#88472A',
    border: '#E4B39D',
  },
};

export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseLocalDate(iso);
  d.setDate(d.getDate() + days);
  return toLocalIso(d);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseLocalDate(fromIso);
  const b = parseLocalDate(toIso);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function detectCycleStarts(entries: PeriodEntry[]): string[] {
  if (entries.length === 0) return [];
  const sortedAsc = [...entries]
    .map((e) => e.date)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort((a, b) => a.localeCompare(b));

  const starts: string[] = [];
  let prev = '';
  for (const date of sortedAsc) {
    if (!prev || diffDaysIso(prev, date) > 2) {
      starts.push(date);
    }
    prev = date;
  }
  return starts.sort((a, b) => b.localeCompare(a));
}

export function getCycleBounds(cycleLength: number, periodLength: number) {
  const len = Math.max(21, Math.min(45, cycleLength));
  const periodEnd = Math.max(2, Math.min(10, Math.min(periodLength, len - 14)));
  const ovulationPeak = Math.max(periodEnd + 3, len - 14);
  const ovulationStart = Math.max(periodEnd + 2, ovulationPeak - 3);
  const ovulationEnd = Math.min(len - 3, ovulationPeak + 4);
  return {
    cycleLength: len,
    periodEnd,
    follicularStart: periodEnd + 1,
    follicularEnd: ovulationStart - 1,
    ovulationStart,
    ovulationPeak,
    ovulationEnd,
    lutealStart: ovulationEnd + 1,
    lutealEnd: len,
  };
}

export function getPhaseForDay(
  cycleDay: number,
  cycleLength: number,
  periodLength: number
): CyclePhase {
  const b = getCycleBounds(cycleLength, periodLength);
  if (cycleDay <= b.periodEnd) return 'menstruation';
  if (cycleDay <= b.follicularEnd) return 'follicular';
  if (cycleDay <= b.ovulationEnd) return 'ovulation';
  return 'luteal';
}

export function getDateCycleInfo(
  targetIso: string,
  latestStartIso: string | null,
  cycleLength: number,
  periodLength: number
): { cycleDay: number; phase: CyclePhase; isOvulationPeak: boolean; isPredictedPeriod: boolean } | null {
  if (!latestStartIso) return null;
  const delta = diffDaysIso(latestStartIso, targetIso);
  if (delta < 0) return null;
  const len = Math.max(21, Math.min(45, cycleLength));
  const mod = delta % len;
  const cycleDay = mod + 1;
  const b = getCycleBounds(len, periodLength);
  const phase = getPhaseForDay(cycleDay, len, periodLength);
  return {
    cycleDay,
    phase,
    isOvulationPeak: cycleDay === b.ovulationPeak,
    isPredictedPeriod: delta >= len && cycleDay <= b.periodEnd,
  };
}

export function getNextPeriodEstimate(
  entries: PeriodEntry[],
  cycleLengthDays: number,
  todayIso: string
): { nextPeriodDate: string; daysUntilNext: number } | null {
  const latestStart = detectCycleStarts(entries)[0] ?? null;
  if (!latestStart) return null;
  const safeLen = Math.max(21, Math.min(45, cycleLengthDays || 28));
  let next = addDaysIso(latestStart, safeLen);
  while (diffDaysIso(todayIso, next) < -safeLen) {
    next = addDaysIso(next, safeLen);
  }
  return {
    nextPeriodDate: next,
    daysUntilNext: diffDaysIso(todayIso, next),
  };
}

