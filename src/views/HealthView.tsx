import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Edit3,
  Trash2,
} from 'lucide-react';
import type { Language, RewardEntry } from '../types/models';
import { getStrings } from '../i18n/translations';
import { formatDate, getMonthName, localizeDigits } from '../utils/format';
import { SearchBar } from '../components/SearchBar';

interface HealthViewProps {
  lang: Language;
  year: number;
  entries: RewardEntry[];
  onYearChange: (year: number) => void;
  onOpenMonth: (year: number, month: number) => void;
  onToggleStatus: (entry: RewardEntry) => Promise<void>;
  onDeleteRequest: (entry: RewardEntry) => void;
}

export const HealthView: React.FC<HealthViewProps> = ({
  lang,
  year,
  entries,
  onYearChange,
  onOpenMonth,
  onToggleStatus,
  onDeleteRequest,
}) => {
  const t = getStrings(lang);
  const [search, setSearch] = useState('');

  const yearEntries = useMemo(
    () => entries.filter((e) => e.year === year),
    [entries, year]
  );

  const monthStats = useMemo(() => {
    const map = new Map<number, { total: number; done: number }>();
    for (let m = 1; m <= 12; m++) {
      map.set(m, { total: 0, done: 0 });
    }
    for (const e of yearEntries) {
      const curr = map.get(e.month) ?? { total: 0, done: 0 };
      curr.total += 1;
      if (e.status === 'done') curr.done += 1;
      map.set(e.month, curr);
    }
    return map;
  }, [yearEntries]);

  const yearDone = yearEntries.filter((e) => e.status === 'done').length;
  const yearPending = yearEntries.length - yearDone;

  const query = search.trim().toLowerCase();
  const filteredEntries = useMemo(() => {
    if (!query) return [];
    return entries.filter((e) => {
      const mEn = getMonthName(e.month, 'en').toLowerCase();
      const mBn = getMonthName(e.month, 'bn').toLowerCase();
      return (
        e.title.toLowerCase().includes(query) ||
        e.note.toLowerCase().includes(query) ||
        e.date.toLowerCase().includes(query) ||
        String(e.year).includes(query) ||
        mEn.includes(query) ||
        mBn.includes(query)
      );
    });
  }, [entries, query]);

  const availableYears = useMemo(() => {
    const current = new Date().getFullYear();
    const set = new Set<number>([current - 2, current - 1, current, current + 1, year]);
    for (const e of entries) set.add(e.year);
    return Array.from(set).sort((a, b) => b - a);
  }, [entries, year]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink-muted">{t.healthTitle}</p>
          <h1 className="text-3xl font-bold text-ink">{t.rewardsTitle}</h1>
          <p className="mt-1 text-base text-ink-secondary">{t.rewardsSubtitle}</p>
        </div>

        {/* Year Selector */}
        <div className="flex items-center gap-2 self-start sm:self-end bg-surface border border-border-hairline rounded-xl p-1">
          <button
            type="button"
            onClick={() => onYearChange(year - 1)}
            aria-label={`${t.selectYear} ${year - 1}`}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <select
            aria-label={t.selectYear}
            value={year}
            onChange={(e) => onYearChange(Number(e.target.value))}
            className="min-h-[44px] px-3 bg-transparent text-lg font-bold text-ink tabular-nums focus:outline-none cursor-pointer"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {localizeDigits(y, lang)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onYearChange(year + 1)}
            aria-label={`${t.selectYear} ${year + 1}`}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Year Summary (Unboxed Metadata) */}
      <div className="flex flex-wrap items-center gap-2 text-base text-ink-secondary tabular-nums">
        <CalendarDays className="w-5 h-5 text-accent shrink-0" aria-hidden="true" />
        <span className="font-semibold text-ink">{localizeDigits(year, lang)}</span>
        <span aria-hidden="true">·</span>
        <span>{localizeDigits(t.rewardCount(yearEntries.length), lang)}</span>
        {yearEntries.length > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>{t.statusSummary(yearDone, yearPending)}</span>
          </>
        )}
      </div>

      {/* Search across Rewards */}
      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t.searchRewards}
        clearLabel={t.clearSearch}
      />

      {/* Search Results OR 12-Month Grid */}
      {query ? (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-ink">
            {t.searchResultsTitle} ({localizeDigits(filteredEntries.length, lang)})
          </h2>
          {filteredEntries.length === 0 ? (
            <div className="p-8 rounded-2xl bg-surface border border-border-hairline text-center text-base text-ink-muted">
              {t.noResults}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="p-5 rounded-2xl bg-surface border border-border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm text-ink-muted tabular-nums">
                      {getMonthName(entry.month, lang)} {localizeDigits(entry.year, lang)}
                      {entry.date ? ` · ${formatDate(entry.date, lang)}` : ''}
                    </p>
                    <h3 className="text-lg font-bold text-ink">{entry.title}</h3>
                    {entry.note && (
                      <p className="text-base text-ink-secondary line-clamp-2">{entry.note}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleStatus(entry)}
                      className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        entry.status === 'done'
                          ? 'bg-done-soft text-done hover:bg-done hover:text-white'
                          : 'bg-pending-soft text-pending hover:bg-pending hover:text-white'
                      }`}
                    >
                      {entry.status === 'done' ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Circle className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{entry.status === 'done' ? t.doneLabel : t.notDoneLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMonth(entry.year, entry.month)}
                      aria-label={t.edit}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRequest(entry)}
                      aria-label={t.delete}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-danger hover:bg-danger-soft cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section
          aria-label={t.allMonths}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
            const stat = monthStats.get(month) ?? { total: 0, done: 0 };
            const pct = stat.total > 0 ? Math.round((stat.done / stat.total) * 100) : 0;
            return (
              <button
                key={month}
                type="button"
                onClick={() => onOpenMonth(year, month)}
                className="group text-left p-5 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between min-h-[116px]"
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <div>
                    <p className="text-sm text-ink-muted tabular-nums">
                      {localizeDigits(String(month).padStart(2, '0'), lang)}
                    </p>
                    <h2 className="text-xl font-bold text-ink mt-0.5">
                      {getMonthName(month, lang)}
                    </h2>
                  </div>
                  <ChevronRight
                    className="w-5 h-5 text-ink-muted group-hover:text-accent shrink-0 mt-1"
                    aria-hidden="true"
                  />
                </div>

                <div className="mt-4 space-y-2 w-full">
                  <p className="text-sm text-ink-secondary tabular-nums">
                    {localizeDigits(t.doneSummary(stat.done, stat.total), lang)}
                  </p>
                  <div className="h-1.5 w-full rounded-full bg-surface-subtle overflow-hidden">
                    <div
                      className="h-full bg-done rounded-full transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
};
