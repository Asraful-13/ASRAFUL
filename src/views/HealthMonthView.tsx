import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Language, RewardEntry, RewardStatus } from '../types/models';
import { getStrings } from '../i18n/translations';
import { formatDate, getMonthName, getTodayIso, localizeDigits } from '../utils/format';
import { SearchBar } from '../components/SearchBar';
import { ModalSheet } from '../components/ModalSheet';

interface HealthMonthViewProps {
  lang: Language;
  year: number;
  month: number;
  entries: RewardEntry[];
  onNavigateMonth: (year: number, month: number) => void;
  onSaveEntry: (
    entry: Omit<RewardEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }
  ) => Promise<void>;
  onToggleStatus: (entry: RewardEntry) => Promise<void>;
  onDeleteRequest: (entry: RewardEntry) => void;
}

export const HealthMonthView: React.FC<HealthMonthViewProps> = ({
  lang,
  year,
  month,
  entries,
  onNavigateMonth,
  onSaveEntry,
  onToggleStatus,
  onDeleteRequest,
}) => {
  const t = getStrings(lang);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<RewardEntry | null>(null);
  const [form, setForm] = useState({
    title: '',
    date: '',
    note: '',
    status: 'not_done' as RewardStatus,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const defaultDateForMonth = () => {
    const today = getTodayIso();
    const [ty, tm] = today.split('-').map(Number);
    if (ty === year && tm === month) return today;
    return `${year}-${String(month).padStart(2, '0')}-01`;
  };

  const monthEntries = useMemo(() => {
    return entries
      .filter((e) => e.year === year && e.month === month)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [entries, year, month]);

  const query = search.trim().toLowerCase();
  const visibleEntries = useMemo(() => {
    if (!query) return monthEntries;
    return monthEntries.filter(
      (e) =>
        e.title.toLowerCase().includes(query) ||
        e.note.toLowerCase().includes(query) ||
        e.date.toLowerCase().includes(query)
    );
  }, [monthEntries, query]);

  const doneCount = monthEntries.filter((e) => e.status === 'done').length;
  const pendingCount = monthEntries.length - doneCount;

  const openAdd = () => {
    setEditingEntry(null);
    setForm({
      title: '',
      date: defaultDateForMonth(),
      note: '',
      status: 'not_done',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (entry: RewardEntry) => {
    setEditingEntry(entry);
    setForm({
      title: entry.title,
      date: entry.date || defaultDateForMonth(),
      note: entry.note,
      status: entry.status,
    });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError(t.requiredField);
      return;
    }
    setSaving(true);
    try {
      await onSaveEntry({
        id: editingEntry?.id,
        createdAt: editingEntry?.createdAt,
        year,
        month,
        title: form.title.trim(),
        date: form.date || defaultDateForMonth(),
        note: form.note.trim(),
        status: form.status,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const goPrevMonth = () => {
    if (month === 1) onNavigateMonth(year - 1, 12);
    else onNavigateMonth(year, month - 1);
  };

  const goNextMonth = () => {
    if (month === 12) onNavigateMonth(year + 1, 1);
    else onNavigateMonth(year, month + 1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-surface border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-ink leading-tight">
              {getMonthName(month, lang)} {localizeDigits(year, lang)}
            </h1>
            <p className="text-sm text-ink-secondary tabular-nums">
              {monthEntries.length === 0
                ? t.rewardsTitle
                : `${t.rewardsTitle} · ${t.statusSummary(doneCount, pendingCount)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-surface border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>{t.addEntry}</span>
        </button>
      </div>

      {monthEntries.length > 0 && (
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={t.searchRewards}
          clearLabel={t.clearSearch}
        />
      )}

      {visibleEntries.length === 0 ? (
        <div className="p-10 rounded-2xl bg-surface border border-border-hairline text-center space-y-4">
          <p className="text-lg text-ink-secondary">
            {query ? t.noResults : t.noEntriesInMonth}
          </p>
          {!query && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>{t.addEntry}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleEntries.map((entry) => (
            <article
              key={entry.id}
              className="p-5 rounded-2xl bg-surface border border-border-hairline space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-sm font-medium text-ink-muted tabular-nums">
                    {entry.date ? formatDate(entry.date, lang) : t.notSet}
                  </p>
                  <h2 className="text-xl font-bold text-ink leading-snug">{entry.title}</h2>
                  {entry.note && (
                    <p className="text-base text-ink-secondary leading-relaxed whitespace-pre-wrap">
                      {entry.note}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onToggleStatus(entry)}
                  className={`self-start inline-flex items-center gap-2 min-h-[46px] px-4 rounded-xl text-base font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    entry.status === 'done'
                      ? 'bg-done-soft text-done hover:bg-done hover:text-white'
                      : 'bg-pending-soft text-pending hover:bg-pending hover:text-white'
                  }`}
                >
                  {entry.status === 'done' ? (
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Circle className="w-5 h-5" aria-hidden="true" />
                  )}
                  <span>{entry.status === 'done' ? t.doneLabel : t.notDoneLabel}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border-hairline">
                <button
                  type="button"
                  onClick={() => openEdit(entry)}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-surface-subtle text-ink font-semibold text-base hover:bg-border-hairline transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                  <span>{t.edit}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteRequest(entry)}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-danger font-semibold text-base hover:bg-danger-soft transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>{t.delete}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        title={editingEntry ? t.editEntry : t.addEntry}
        onClose={() => setModalOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.entryTitle} *</span>
            <input
              type="text"
              required
              placeholder={t.entryTitlePlaceholder}
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.entryDate}</span>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.entryStatus}</span>
            <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-surface-subtle">
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, status: 'done' }))}
                className={`min-h-[48px] flex items-center justify-center gap-2 rounded-lg text-base font-semibold transition-colors cursor-pointer ${
                  form.status === 'done'
                    ? 'bg-done text-white'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>{t.doneLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, status: 'not_done' }))}
                className={`min-h-[48px] flex items-center justify-center gap-2 rounded-lg text-base font-semibold transition-colors cursor-pointer ${
                  form.status === 'not_done'
                    ? 'bg-pending text-white'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Circle className="w-5 h-5" aria-hidden="true" />
                <span>{t.notDoneLabel}</span>
              </button>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.entryNote}</span>
            <textarea
              rows={4}
              placeholder={t.entryNotePlaceholder}
              value={form.note}
              onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
              className="w-full p-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none resize-y"
            />
          </label>

          {error && (
            <p role="alert" className="text-base font-medium text-danger">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
