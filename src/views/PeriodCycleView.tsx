import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Droplets,
  Image as ImageIcon,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { Language, PeriodEntry, PeriodFlow } from '../types/models';
import { getStrings } from '../i18n/translations';
import { formatDate, getMonthName, getTodayIso, localizeDigits } from '../utils/format';
import {
  PHASE_COLORS,
  addDaysIso,
  detectCycleStarts,
  diffDaysIso,
  getCycleBounds,
  getDateCycleInfo,
  getNextPeriodEstimate,
  getPhaseForDay,
  toLocalIso,
  type CyclePhase,
} from '../utils/periodCycle';
import type { NotificationStatus } from '../utils/notifications';
import { SearchBar } from '../components/SearchBar';
import { ModalSheet } from '../components/ModalSheet';
import { PeriodReminderBanner } from '../components/PeriodReminderBanner';

interface PeriodCycleViewProps {
  lang: Language;
  entries: PeriodEntry[];
  cycleLengthDays: number;
  periodLengthDays: number;
  periodReminderEnabled: boolean;
  notificationStatus: NotificationStatus;
  bannerDismissed: boolean;
  onDismissBanner: () => void;
  onToggleReminder: (enabled: boolean) => Promise<void>;
  onEnableNotifications: () => Promise<void>;
  onSendTestReminder: () => Promise<void>;
  onSaveDate: (date: string, flow: PeriodFlow, note: string) => Promise<void>;
  onSaveRange: (startDate: string, days: number, flow: PeriodFlow, note: string) => Promise<void>;
  onDeleteEntry: (entry: PeriodEntry) => void;
  onUpdateCycleSettings: (cycleLengthDays: number, periodLengthDays: number) => Promise<void>;
}

const REFERENCE_IMAGE_PATH = '/assets/aistudio/image_77cc2c68.png';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcSectorPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number
) {
  const p1 = polarToCartesian(cx, cy, outerR, startDeg);
  const p2 = polarToCartesian(cx, cy, outerR, endDeg);
  const p3 = polarToCartesian(cx, cy, innerR, endDeg);
  const p4 = polarToCartesian(cx, cy, innerR, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const PeriodCycleView: React.FC<PeriodCycleViewProps> = ({
  lang,
  entries,
  cycleLengthDays,
  periodLengthDays,
  periodReminderEnabled,
  notificationStatus,
  bannerDismissed,
  onDismissBanner,
  onToggleReminder,
  onEnableNotifications,
  onSendTestReminder,
  onSaveDate,
  onSaveRange,
  onDeleteEntry,
  onUpdateCycleSettings,
}) => {
  const t = getStrings(lang);
  const todayIso = getTodayIso();
  const [todayY, todayM] = todayIso.split('-').map(Number);

  const [calYear, setCalYear] = useState(todayY);
  const [calMonth, setCalMonth] = useState(todayM); // 1..12
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [flow, setFlow] = useState<PeriodFlow>('medium');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [activePhase, setActivePhase] = useState<CyclePhase>('menstruation');
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tempCycleLen, setTempCycleLen] = useState(cycleLengthDays);
  const [tempPeriodLen, setTempPeriodLen] = useState(periodLengthDays);

  const entryMap = useMemo(() => {
    const map = new Map<string, PeriodEntry>();
    for (const e of entries) map.set(e.date, e);
    return map;
  }, [entries]);

  const cycleStarts = useMemo(() => detectCycleStarts(entries), [entries]);
  const latestStart = cycleStarts[0] ?? null;

  const bounds = useMemo(
    () => getCycleBounds(cycleLengthDays, periodLengthDays),
    [cycleLengthDays, periodLengthDays]
  );

  const todayCycleInfo = useMemo(
    () => getDateCycleInfo(todayIso, latestStart, cycleLengthDays, periodLengthDays),
    [todayIso, latestStart, cycleLengthDays, periodLengthDays]
  );

  const nextEstimate = useMemo(
    () => getNextPeriodEstimate(entries, cycleLengthDays, todayIso),
    [entries, cycleLengthDays, todayIso]
  );
  const nextPeriodDate = nextEstimate?.nextPeriodDate ?? null;

  const nextOvulationDate = useMemo(() => {
    if (!latestStart) return null;
    return addDaysIso(latestStart, bounds.ovulationPeak - 1);
  }, [latestStart, bounds.ovulationPeak]);

  const daysUntilNext = nextEstimate?.daysUntilNext ?? null;

  const selectCalendarDate = (iso: string) => {
    setSelectedDate(iso);
    const existing = entryMap.get(iso);
    if (existing) {
      setFlow(existing.flow);
      setNote(existing.note);
    } else {
      setFlow('medium');
      setNote('');
    }
    const [y, m] = iso.split('-').map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m);
    }
  };

  // Ensure form stays synced when entries change (e.g. after delete)
  const selectedEntry = entryMap.get(selectedDate);

  const goPrevMonth = () => {
    if (calMonth === 1) {
      setCalYear((y) => y - 1);
      setCalMonth(12);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (calMonth === 12) {
      setCalYear((y) => y + 1);
      setCalMonth(1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setCalYear(todayY);
    setCalMonth(todayM);
    selectCalendarDate(todayIso);
  };

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth - 1, 1, 12, 0, 0);
    const startWeekday = firstDay.getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(calYear, calMonth, 0).getDate();
    const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ iso: '', day: 0, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toLocalIso(new Date(calYear, calMonth - 1, d, 12, 0, 0));
      cells.push({ iso, day: d, inMonth: true });
    }
    return cells;
  }, [calYear, calMonth]);

  const handleSaveSingle = async () => {
    setSaving(true);
    try {
      await onSaveDate(selectedDate, flow, note.trim());
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRangeClick = async () => {
    setSaving(true);
    try {
      await onSaveRange(selectedDate, periodLengthDays, flow, note.trim());
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeCycle = Math.max(21, Math.min(45, Number(tempCycleLen) || 28));
    const safePeriod = Math.max(2, Math.min(10, Number(tempPeriodLen) || 5));
    await onUpdateCycleSettings(safeCycle, safePeriod);
    setSettingsOpen(false);
  };

  const phaseInfo: Record<CyclePhase, { title: string; desc: string }> = {
    menstruation: { title: t.phaseMenstruation, desc: t.phaseMenstruationDesc },
    follicular: { title: t.phaseFollicular, desc: t.phaseFollicularDesc },
    ovulation: { title: t.phaseOvulation, desc: t.phaseOvulationDesc },
    luteal: { title: t.phaseLuteal, desc: t.phaseLutealDesc },
  };

  const highlightedPhase: CyclePhase = todayCycleInfo?.phase ?? activePhase;

  const query = search.trim().toLowerCase();
  const visibleHistory = useMemo(() => {
    if (!query) return entries;
    return entries.filter((e) => {
      const formatted = formatDate(e.date, lang).toLowerCase();
      return (
        e.date.includes(query) ||
        formatted.includes(query) ||
        e.note.toLowerCase().includes(query) ||
        e.flow.includes(query)
      );
    });
  }, [entries, query, lang]);

  const flowLabel = (f: PeriodFlow) => {
    if (f === 'light') return t.flowLight;
    if (f === 'heavy') return t.flowHeavy;
    return t.flowMedium;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink-muted">{t.personalTitle}</p>
          <h1 className="text-3xl font-bold text-ink flex items-center gap-2.5">
            <Droplet
              className="w-7 h-7 shrink-0"
              style={{ color: '#B91C1C', fill: '#B91C1C' }}
              aria-hidden="true"
            />
            <span>{t.periodTitle}</span>
          </h1>
          <p className="mt-1 text-base text-ink-secondary">{t.periodPageSubtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setRefModalOpen(true)}
            className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>{t.viewReferenceChart}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTempCycleLen(cycleLengthDays);
              setTempPeriodLen(periodLengthDays);
              setSettingsOpen(true);
            }}
            aria-label={t.cycleSettingsTitle}
            className="inline-flex items-center justify-center min-w-[46px] min-h-[46px] px-3.5 rounded-xl border border-border-strong bg-surface text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 1-Day-Before Period Reminder Banner */}
      {periodReminderEnabled &&
        !bannerDismissed &&
        nextPeriodDate &&
        (daysUntilNext === 1 || daysUntilNext === 0) && (
          <PeriodReminderBanner
            lang={lang}
            nextPeriodDate={nextPeriodDate}
            daysUntilNext={daysUntilNext}
            onDismiss={onDismissBanner}
          />
        )}

      {/* Main Layout: Calendar + Selected Date Editor | 28-Day Cycle Wheel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Calendar + Date Save Panel */}
        <div className="lg:col-span-7 space-y-5">
          {/* Calendar Card */}
          <section className="p-5 sm:p-6 rounded-2xl bg-surface border border-border-hairline space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Previous month"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <h2 className="text-xl sm:text-2xl font-bold text-ink px-2 tabular-nums">
                  {getMonthName(calMonth, lang)} {localizeDigits(calYear, lang)}
                </h2>
                <button
                  type="button"
                  onClick={goNextMonth}
                  aria-label="Next month"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={goToday}
                className="min-h-[44px] px-3.5 rounded-xl bg-surface-subtle text-ink font-semibold text-sm hover:bg-border-hairline transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.periodToday}
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {t.dayShort.map((d) => (
                <div key={d} className="py-1.5 text-sm font-semibold text-ink-muted">
                  {d}
                </div>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.inMonth) {
                  return <div key={`empty_${idx}`} className="min-h-[46px] sm:min-h-[52px]" />;
                }
                const saved = entryMap.get(cell.iso);
                const isSelected = cell.iso === selectedDate;
                const isToday = cell.iso === todayIso;
                const cInfo = getDateCycleInfo(
                  cell.iso,
                  latestStart,
                  cycleLengthDays,
                  periodLengthDays
                );

                let styleClasses = 'bg-surface border border-border-hairline/70 text-ink hover:bg-surface-subtle';
                let inlineStyle: React.CSSProperties | undefined;

                if (saved) {
                  styleClasses = 'text-white font-bold border border-transparent';
                  inlineStyle = { backgroundColor: PHASE_COLORS.menstruation.stroke };
                } else if (cInfo?.isPredictedPeriod) {
                  styleClasses = 'font-semibold border border-dashed';
                  inlineStyle = {
                    backgroundColor: PHASE_COLORS.menstruation.softBg,
                    color: PHASE_COLORS.menstruation.text,
                    borderColor: PHASE_COLORS.menstruation.border,
                  };
                } else if (cInfo) {
                  const pColor = PHASE_COLORS[cInfo.phase];
                  styleClasses = cInfo.isOvulationPeak ? 'font-bold border' : 'border border-transparent';
                  inlineStyle = {
                    backgroundColor: pColor.softBg,
                    color: pColor.text,
                    borderColor: cInfo.isOvulationPeak ? pColor.stroke : 'transparent',
                  };
                }

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => selectCalendarDate(cell.iso)}
                    aria-label={`${formatDate(cell.iso, lang)}${saved ? ` — ${t.cycleSavedBadge}` : ''}`}
                    aria-pressed={isSelected}
                    style={inlineStyle}
                    className={`relative min-h-[46px] sm:min-h-[52px] rounded-xl flex flex-col items-center justify-center transition-transform active:scale-[0.96] cursor-pointer ${styleClasses} ${
                      isSelected ? 'ring-2 ring-accent ring-offset-2' : ''
                    }`}
                  >
                    <span
                      className={`text-base sm:text-lg tabular-nums leading-none ${
                        isToday ? 'underline decoration-2 underline-offset-4' : ''
                      }`}
                    >
                      {localizeDigits(cell.day, lang)}
                    </span>
                    {saved && (
                      <Droplet
                        className="mt-0.5 w-3.5 h-3.5"
                        style={{ color: '#FFFFFF', fill: '#FFFFFF' }}
                        aria-hidden="true"
                      />
                    )}
                    {!saved && cInfo?.isPredictedPeriod && (
                      <Droplet
                        className="mt-0.5 w-3 h-3"
                        style={{ color: '#B91C1C', fill: 'rgba(185, 28, 28, 0.25)' }}
                        aria-hidden="true"
                      />
                    )}
                    {!saved && !cInfo?.isPredictedPeriod && cInfo?.isOvulationPeak && (
                      <span
                        className="mt-1 w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: PHASE_COLORS.ovulation.stroke }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quiet Color Legend */}
            <div className="pt-4 border-t border-border-hairline flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Droplet
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: '#B91C1C', fill: '#B91C1C' }}
                  aria-hidden="true"
                />
                <span>{t.phaseSavedPeriod}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Droplet
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: '#B91C1C', fill: 'rgba(185, 28, 28, 0.22)' }}
                  aria-hidden="true"
                />
                <span>{t.phasePredictedPeriod}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: PHASE_COLORS.follicular.stroke }}
                  aria-hidden="true"
                />
                <span>{t.phaseFollicular.split(' (')[0]}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: PHASE_COLORS.ovulation.stroke }}
                  aria-hidden="true"
                />
                <span>{t.phaseOvulation.split(' (')[0]}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: PHASE_COLORS.luteal.stroke }}
                  aria-hidden="true"
                />
                <span>{t.phaseLuteal.split(' (')[0]}</span>
              </span>
            </div>
          </section>

          {/* Selected Date Save Form */}
          <section className="p-5 sm:p-6 rounded-2xl bg-surface border border-border-hairline space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-ink-muted">{t.selectedDateLabel}</p>
                <h2 className="text-2xl font-bold text-ink tabular-nums flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-accent" aria-hidden="true" />
                  <span>{formatDate(selectedDate, lang)}</span>
                </h2>
              </div>
              {selectedEntry && (
                <span className="text-sm font-semibold" style={{ color: PHASE_COLORS.menstruation.text }}>
                  {t.cycleSavedBadge} · {flowLabel(selectedEntry.flow)}
                </span>
              )}
            </div>

            {/* Flow selector with blood droplet indicators */}
            <div className="space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.flowLabel}</span>
              <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-subtle">
                {(['light', 'medium', 'heavy'] as PeriodFlow[]).map((f) => {
                  const dropCount = f === 'light' ? 1 : f === 'medium' ? 2 : 3;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFlow(f)}
                      className={`min-h-[50px] px-2 rounded-lg text-base font-semibold transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                        flow === f
                          ? 'bg-surface text-ink shadow-xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-0.5" aria-hidden="true">
                        {Array.from({ length: dropCount }).map((_, i) => (
                          <Droplet
                            key={i}
                            className="w-3.5 h-3.5"
                            style={{ color: '#B91C1C', fill: '#B91C1C' }}
                          />
                        ))}
                      </span>
                      <span>{flowLabel(f)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Note */}
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.notesLabel}</span>
              <textarea
                rows={2}
                placeholder={t.periodNotePlaceholder}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full p-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none resize-y"
              />
            </label>

            {/* Primary Save Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSingle}
                className="min-h-[52px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="w-5 h-5" aria-hidden="true" />
                <span>{selectedEntry ? t.updateDate : t.saveDate}</span>
              </button>

              {selectedEntry ? (
                <button
                  type="button"
                  onClick={() => onDeleteEntry(selectedEntry)}
                  className="min-h-[52px] px-5 inline-flex items-center justify-center gap-2 rounded-xl border border-danger/35 text-danger font-semibold text-base hover:bg-danger-soft transition-colors cursor-pointer"
                >
                  <Trash2 className="w-5 h-5" aria-hidden="true" />
                  <span>{t.removeDate}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveRangeClick}
                  className="min-h-[52px] px-4 inline-flex items-center justify-center gap-2 rounded-xl font-semibold text-base transition-colors cursor-pointer disabled:opacity-60 border"
                  style={{
                    backgroundColor: PHASE_COLORS.menstruation.softBg,
                    color: PHASE_COLORS.menstruation.text,
                    borderColor: PHASE_COLORS.menstruation.border,
                  }}
                >
                  <Droplets className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{t.markRangeBtn(periodLengthDays)}</span>
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Right: Interactive 28-Day Cycle Wheel + Estimates */}
        <section className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-surface border border-border-hairline space-y-5">
          <div>
            <h2 className="text-xl font-bold text-ink">{t.cycleWheelTitle}</h2>
            <p className="mt-1 text-base text-ink-secondary tabular-nums">
              {todayCycleInfo
                ? t.cycleDayLabel(todayCycleInfo.cycleDay, cycleLengthDays)
                : t.cycleNoStartYet}
            </p>
          </div>

          {/* Interactive SVG Cycle Wheel (inspired by attached 28-day diagram) */}
          <div className="flex justify-center">
            <svg
              viewBox="0 0 320 320"
              className="w-full max-w-[300px] h-auto"
              role="img"
              aria-label={t.cycleWheelTitle}
            >
              {Array.from({ length: cycleLengthDays }, (_, idx) => {
                const day = idx + 1;
                const phase = getPhaseForDay(day, cycleLengthDays, periodLengthDays);
                const sliceDeg = 360 / cycleLengthDays;
                const startDeg = idx * sliceDeg;
                const endDeg = startDeg + sliceDeg - 0.6;
                const isTodayDay = todayCycleInfo?.cycleDay === day;
                const isOvulationPeak = day === bounds.ovulationPeak;
                const midDeg = startDeg + sliceDeg / 2;
                const labelPos = polarToCartesian(160, 160, 130, midDeg);
                const outerR = isTodayDay ? 152 : 146;
                const innerR = isTodayDay ? 108 : 112;

                return (
                  <g
                    key={day}
                    className="cursor-pointer"
                    onClick={() => setActivePhase(phase)}
                  >
                    <path
                      d={arcSectorPath(160, 160, outerR, innerR, startDeg, endDeg)}
                      fill={PHASE_COLORS[phase].stroke}
                      opacity={isTodayDay || activePhase === phase ? 1 : 0.78}
                      stroke={isTodayDay ? '#132523' : isOvulationPeak ? '#FFFFFF' : 'none'}
                      strokeWidth={isTodayDay ? 2.5 : isOvulationPeak ? 2 : 0}
                    />
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFFFFF"
                      fontSize={cycleLengthDays > 32 ? '8.5' : '10'}
                      fontWeight={isTodayDay || isOvulationPeak ? '700' : '600'}
                    >
                      {localizeDigits(day, lang)}
                    </text>
                  </g>
                );
              })}

              {/* Center info circle */}
              <circle
                cx="160"
                cy="160"
                r="96"
                fill={PHASE_COLORS[highlightedPhase].softBg}
              />
              <text
                x="160"
                y="142"
                textAnchor="middle"
                fill={PHASE_COLORS[highlightedPhase].text}
                fontSize="13"
                fontWeight="600"
              >
                {t.cycleDayPrefix}
              </text>
              <text
                x="160"
                y="174"
                textAnchor="middle"
                fill="#132523"
                fontSize="36"
                fontWeight="700"
              >
                {todayCycleInfo
                  ? localizeDigits(todayCycleInfo.cycleDay, lang)
                  : localizeDigits(cycleLengthDays, lang)}
              </text>
              <text
                x="160"
                y="204"
                textAnchor="middle"
                fill={PHASE_COLORS[highlightedPhase].text}
                fontSize="11.5"
                fontWeight="600"
              >
                {phaseInfo[activePhase].title.split(' (')[0]}
              </text>
            </svg>
          </div>

          {/* Phase selector buttons */}
          <div className="grid grid-cols-2 gap-2">
            {(['menstruation', 'follicular', 'ovulation', 'luteal'] as CyclePhase[]).map((p) => {
              const selected = activePhase === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setActivePhase(p)}
                  style={{
                    backgroundColor: selected ? PHASE_COLORS[p].softBg : undefined,
                    borderColor: selected ? PHASE_COLORS[p].stroke : undefined,
                    color: selected ? PHASE_COLORS[p].text : undefined,
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
                    selected ? '' : 'bg-surface border-border-hairline text-ink-secondary hover:bg-surface-subtle'
                  }`}
                >
                  {p === 'menstruation' ? (
                    <Droplet
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: '#B91C1C', fill: '#B91C1C' }}
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: PHASE_COLORS[p].stroke }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{phaseInfo[p].title.split(' (')[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Selected Phase Description */}
          <div
            className="p-4 rounded-xl border"
            style={{
              backgroundColor: PHASE_COLORS[activePhase].softBg,
              borderColor: PHASE_COLORS[activePhase].border,
            }}
          >
            <h3 className="text-base font-bold" style={{ color: PHASE_COLORS[activePhase].text }}>
              {phaseInfo[activePhase].title}
            </h3>
            <p className="mt-1 text-base text-ink-secondary leading-relaxed">
              {phaseInfo[activePhase].desc}
            </p>
          </div>

          {/* Estimates */}
          {nextPeriodDate && (
            <dl className="divide-y divide-border-hairline border-t border-border-hairline pt-2 text-base">
              <div className="py-3 flex flex-wrap justify-between gap-2">
                <dt className="text-ink-secondary">{t.nextPeriodLabel}</dt>
                <dd className="font-bold text-ink tabular-nums text-right">
                  {formatDate(nextPeriodDate, lang)}
                  {daysUntilNext !== null && (
                    <span className="block text-sm font-medium text-ink-muted">
                      {daysUntilNext >= 0
                        ? t.daysLeftLabel(daysUntilNext)
                        : t.daysPastLabel(Math.abs(daysUntilNext))}
                    </span>
                  )}
                </dd>
              </div>
              {nextOvulationDate && (
                <div className="py-3 flex flex-wrap justify-between gap-2">
                  <dt className="text-ink-secondary">{t.ovulationDayLabel}</dt>
                  <dd className="font-bold text-ink tabular-nums">
                    {formatDate(nextOvulationDate, lang)}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </section>
      </div>

      {/* Saved Dates History List */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink">
            {t.savedHistoryTitle} ({localizeDigits(entries.length, lang)})
          </h2>
        </div>

        {entries.length > 0 && (
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder={t.searchPeriod}
            clearLabel={t.clearSearch}
          />
        )}

        {visibleHistory.length === 0 ? (
          <div className="p-8 rounded-2xl bg-surface border border-border-hairline text-center text-base text-ink-muted">
            {query ? t.noResults : t.noPeriodDates}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleHistory.map((entry) => (
              <div
                key={entry.id}
                className="p-4 sm:p-5 rounded-2xl bg-surface border border-border-hairline flex items-start justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => selectCalendarDate(entry.date)}
                  className="text-left min-w-0 flex-1 cursor-pointer space-y-1"
                >
                  <p className="text-lg font-bold text-ink tabular-nums">
                    {formatDate(entry.date, lang)}
                  </p>
                  <p
                    className="text-sm font-semibold inline-flex items-center gap-1"
                    style={{ color: '#B91C1C' }}
                  >
                    {Array.from({
                      length: entry.flow === 'light' ? 1 : entry.flow === 'medium' ? 2 : 3,
                    }).map((_, i) => (
                      <Droplet
                        key={i}
                        className="w-3.5 h-3.5"
                        style={{ color: '#B91C1C', fill: '#B91C1C' }}
                        aria-hidden="true"
                      />
                    ))}
                    <span className="ml-0.5">{flowLabel(entry.flow)}</span>
                  </p>
                  {entry.note && (
                    <p className="text-base text-ink-secondary line-clamp-2">{entry.note}</p>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry)}
                  aria-label={t.delete}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-danger hover:bg-danger-soft transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reference Chart Modal (uses attached image directly) */}
      <ModalSheet
        open={refModalOpen}
        title={t.referenceChartTitle}
        onClose={() => setRefModalOpen(false)}
        closeLabel={t.close}
      >
        <div className="space-y-4">
          <div className="rounded-xl overflow-hidden border border-border-hairline bg-white">
            <img
              src={REFERENCE_IMAGE_PATH}
              alt={t.referenceChartTitle}
              className="w-full h-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="space-y-2 text-base text-ink-secondary">
            <p><strong style={{ color: PHASE_COLORS.menstruation.text }}>{t.phaseMenstruation}:</strong> {t.phaseMenstruationDesc}</p>
            <p><strong style={{ color: PHASE_COLORS.follicular.text }}>{t.phaseFollicular}:</strong> {t.phaseFollicularDesc}</p>
            <p><strong style={{ color: PHASE_COLORS.ovulation.text }}>{t.phaseOvulation}:</strong> {t.phaseOvulationDesc}</p>
            <p><strong style={{ color: PHASE_COLORS.luteal.text }}>{t.phaseLuteal}:</strong> {t.phaseLutealDesc}</p>
          </div>
        </div>
      </ModalSheet>

      {/* Cycle Length Settings Modal */}
      <ModalSheet
        open={settingsOpen}
        title={t.cycleSettingsTitle}
        onClose={() => setSettingsOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSaveSettings} className="space-y-5">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.cycleLengthLabel}</span>
            <input
              type="number"
              min={21}
              max={45}
              value={tempCycleLen}
              onChange={(e) => setTempCycleLen(Number(e.target.value))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-lg font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.periodLengthLabel}</span>
            <input
              type="number"
              min={2}
              max={10}
              value={tempPeriodLen}
              onChange={(e) => setTempPeriodLen(Number(e.target.value))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-lg font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
            />
          </label>

          {/* 1-Day-Before Period Reminder Controls */}
          <div className="pt-4 border-t border-border-hairline space-y-3.5">
            <h3 className="text-lg font-bold text-ink flex items-center gap-2">
              <Bell className="w-5 h-5" style={{ color: '#B91C1C' }} aria-hidden="true" />
              <span>{t.periodReminderSection}</span>
            </h3>

            <button
              type="button"
              role="switch"
              aria-checked={periodReminderEnabled}
              onClick={() => onToggleReminder(!periodReminderEnabled)}
              className="w-full min-h-[52px] py-2 flex items-center justify-between gap-4 text-left cursor-pointer"
            >
              <span className="text-base font-medium text-ink">{t.periodReminderToggle}</span>
              <span
                className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  periodReminderEnabled ? 'bg-accent justify-end' : 'bg-border-strong justify-start'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            <p className="text-sm text-ink-secondary leading-relaxed">
              {notificationStatus === 'granted'
                ? t.periodReminderStatusGranted
                : notificationStatus === 'denied'
                ? t.periodReminderStatusDenied
                : notificationStatus === 'unsupported'
                ? t.periodReminderStatusUnsupported
                : t.periodReminderStatusDefault}
            </p>

            {notificationStatus === 'default' && (
              <button
                type="button"
                onClick={onEnableNotifications}
                className="w-full min-h-[46px] px-4 rounded-xl border border-accent/40 bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
              >
                {t.periodReminderEnableBrowser}
              </button>
            )}

            <button
              type="button"
              onClick={onSendTestReminder}
              className="w-full min-h-[46px] px-4 rounded-xl border border-border-strong bg-surface-subtle text-ink font-semibold text-base hover:bg-border-hairline transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>{t.periodReminderTestBtn}</span>
            </button>

            <p className="text-xs text-ink-muted leading-relaxed">{t.periodReminderOfflineNote}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover cursor-pointer"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
