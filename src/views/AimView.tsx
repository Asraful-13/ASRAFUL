import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Pencil,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import type { AimPeriodType, AimRecord, AimStatus, Language } from '../types/models';
import { getStrings } from '../i18n/translations';
import { getMonthName, localizeDigits } from '../utils/format';
import { SearchBar } from '../components/SearchBar';
import { ModalSheet } from '../components/ModalSheet';

interface AimViewProps {
  lang: Language;
  records: AimRecord[];
  onSaveRecord: (
    record: Omit<AimRecord, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: string;
    }
  ) => Promise<void>;
  onToggleStatus: (record: AimRecord) => Promise<void>;
  onDeleteRequest: (record: AimRecord) => void;
}

export const AimView: React.FC<AimViewProps> = ({
  lang,
  records,
  onSaveRecord,
  onToggleStatus,
  onDeleteRequest,
}) => {
  const t = getStrings(lang);
  const now = new Date();
  const [activeType, setActiveType] = useState<AimPeriodType>('monthly');
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [search, setSearch] = useState('');

  // Modal form state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AimRecord | null>(null);
  const [formType, setFormType] = useState<AimPeriodType>('monthly');
  const [formYear, setFormYear] = useState<number>(now.getFullYear());
  const [formMonth, setFormMonth] = useState<number>(now.getMonth() + 1);
  const [formTitle, setFormTitle] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formStatus, setFormStatus] = useState<AimStatus>('not_done');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const openAddModal = () => {
    setEditing(null);
    setFormType(activeType);
    setFormYear(selectedYear);
    setFormMonth(selectedMonth);
    setFormTitle('');
    setFormNote('');
    setFormStatus('not_done');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (record: AimRecord) => {
    setEditing(record);
    setFormType(record.type);
    setFormYear(record.year);
    setFormMonth(record.month ?? selectedMonth);
    setFormTitle(record.title);
    setFormNote(record.note);
    setFormStatus(record.status);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = formTitle.trim();
    if (!trimmedTitle) {
      setFormError(t.requiredField);
      return;
    }
    const safeYear = Math.max(1900, Math.min(2200, Number(formYear) || now.getFullYear()));
    setSaving(true);
    try {
      await onSaveRecord({
        id: editing?.id,
        createdAt: editing?.createdAt,
        type: formType,
        year: safeYear,
        month: formType === 'monthly' ? formMonth : undefined,
        title: trimmedTitle,
        note: formNote.trim(),
        status: formStatus,
      });
      setActiveType(formType);
      setSelectedYear(safeYear);
      if (formType === 'monthly') {
        setSelectedMonth(formMonth);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const prevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedYear((y) => y - 1);
      setSelectedMonth(12);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedYear((y) => y + 1);
      setSelectedMonth(1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const periodRecords = useMemo(() => {
    return records.filter((r) => {
      if (r.type !== activeType) return false;
      if (r.year !== selectedYear) return false;
      if (activeType === 'monthly' && (r.month ?? 1) !== selectedMonth) return false;
      return true;
    });
  }, [records, activeType, selectedYear, selectedMonth]);

  const query = search.trim().toLowerCase();
  const visibleRecords = useMemo(() => {
    if (!query) return periodRecords;
    return periodRecords.filter(
      (r) =>
        r.title.toLowerCase().includes(query) ||
        r.note.toLowerCase().includes(query)
    );
  }, [periodRecords, query]);

  const doneCount = useMemo(
    () => periodRecords.filter((r) => r.status === 'done').length,
    [periodRecords]
  );
  const totalCount = periodRecords.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink flex items-center gap-2.5">
            <Target className="w-7 h-7 text-accent shrink-0" aria-hidden="true" />
            <span>{t.aimTitle}</span>
          </h1>
          <p className="mt-1 text-base text-ink-secondary">{t.aimSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>{t.addAim}</span>
        </button>
      </div>

      {/* Monthly / Yearly Switch + Period Selector */}
      <section className="p-5 sm:p-6 rounded-2xl bg-surface border border-border-hairline space-y-5">
        <div
          className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-subtle border border-border-hairline"
          role="tablist"
          aria-label={t.aimTypeLabel}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeType === 'monthly'}
            onClick={() => setActiveType('monthly')}
            className={`min-h-[48px] px-4 rounded-lg text-base font-semibold transition-colors cursor-pointer ${
              activeType === 'monthly'
                ? 'bg-surface text-accent shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            {t.aimMonthly}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeType === 'yearly'}
            onClick={() => setActiveType('yearly')}
            className={`min-h-[48px] px-4 rounded-lg text-base font-semibold transition-colors cursor-pointer ${
              activeType === 'yearly'
                ? 'bg-surface text-accent shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            {t.aimYearly}
          </button>
        </div>

        {/* Date / Year Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          {activeType === 'monthly' ? (
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Previous month"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <p className="text-xl font-bold text-ink px-2 tabular-nums text-center min-w-[180px]">
                {getMonthName(selectedMonth, lang)} {localizeDigits(selectedYear, lang)}
              </p>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Next month"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y - 1)}
                aria-label="Previous year"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <p className="text-xl font-bold text-ink px-2 tabular-nums text-center min-w-[120px]">
                {localizeDigits(selectedYear, lang)}
              </p>
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y + 1)}
                aria-label="Next year"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border-hairline text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Unboxed progress summary */}
          <div className="sm:text-right space-y-1.5 min-w-[180px]">
            <p className="text-base font-semibold text-ink tabular-nums">
              {t.aimProgressSummary(doneCount, totalCount)}
            </p>
            <div className="h-2 w-full sm:w-48 sm:ml-auto rounded-full bg-surface-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Search */}
      {periodRecords.length > 0 && (
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={t.searchAim}
          clearLabel={t.clearSearch}
        />
      )}

      {/* Aim List */}
      {visibleRecords.length === 0 ? (
        <div className="p-8 rounded-2xl bg-surface border border-border-hairline text-center space-y-3">
          <Target className="w-10 h-10 text-ink-muted mx-auto" aria-hidden="true" />
          <p className="text-lg text-ink-secondary">
            {query
              ? t.noResults
              : activeType === 'monthly'
              ? t.noMonthlyAims
              : t.noYearlyAims}
          </p>
          {!query && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-2 inline-flex items-center gap-2 min-h-[46px] px-5 rounded-xl bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>{t.addAim}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRecords.map((record) => {
            const isDone = record.status === 'done';
            return (
              <article
                key={record.id}
                className="p-4 sm:p-5 rounded-2xl bg-surface border border-border-hairline flex items-start gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => onToggleStatus(record)}
                  aria-label={isDone ? t.markNotDone : t.markDone}
                  className="min-w-[44px] min-h-[44px] -ml-1 -mt-1 flex items-center justify-center rounded-xl hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
                >
                  {isDone ? (
                    <CheckCircle2 className="w-7 h-7 text-done" aria-hidden="true" />
                  ) : (
                    <Circle className="w-7 h-7 text-ink-muted" aria-hidden="true" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <h2
                    className={`text-lg font-bold leading-snug break-words ${
                      isDone ? 'text-ink-muted line-through' : 'text-ink'
                    }`}
                  >
                    {record.title}
                  </h2>
                  {record.note && (
                    <p className="mt-1 text-base text-ink-secondary whitespace-pre-wrap break-words leading-relaxed">
                      {record.note}
                    </p>
                  )}
                  <p className="mt-2 text-sm text-ink-muted">
                    {isDone ? t.aimAchievedLabel : t.aimPendingLabel}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(record)}
                    aria-label={t.edit}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-ink-secondary hover:text-accent hover:bg-accent-soft transition-colors cursor-pointer"
                  >
                    <Pencil className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(record)}
                    aria-label={t.delete}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-ink-secondary hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Aim Modal */}
      <ModalSheet
        open={modalOpen}
        title={editing ? t.editAim : t.addAim}
        onClose={() => setModalOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Type Switch */}
          <div className="space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.aimTypeLabel}</span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-subtle border border-border-hairline">
              {(['monthly', 'yearly'] as AimPeriodType[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setFormType(kind)}
                  className={`min-h-[46px] rounded-lg text-base font-semibold transition-colors cursor-pointer ${
                    formType === kind
                      ? 'bg-surface text-accent shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {kind === 'monthly' ? t.aimMonthly : t.aimYearly}
                </button>
              ))}
            </div>
          </div>

          {/* Year & optional Month */}
          <div className={`grid gap-3 ${formType === 'monthly' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.selectYear}</span>
              <input
                type="number"
                min={1900}
                max={2200}
                value={formYear}
                onChange={(e) => setFormYear(Number(e.target.value))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
              />
            </label>

            {formType === 'monthly' && (
              <label className="block space-y-1.5">
                <span className="text-base font-semibold text-ink">{t.selectMonth}</span>
                <select
                  value={formMonth}
                  onChange={(e) => setFormMonth(Number(e.target.value))}
                  className="w-full min-h-[50px] px-3 rounded-xl border border-border-strong bg-surface text-base font-semibold text-ink focus:border-accent focus:outline-none"
                >
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                    <option key={m} value={m}>
                      {getMonthName(m, lang)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Title */}
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.aimTitleLabel}</span>
            <input
              type="text"
              value={formTitle}
              onChange={(e) => {
                setFormTitle(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder={
                formType === 'monthly'
                  ? t.aimTitlePlaceholderMonthly
                  : t.aimTitlePlaceholderYearly
              }
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          {/* Note */}
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">
              {t.entryNote}{' '}
              <span className="text-sm font-normal text-ink-muted">({t.optional})</span>
            </span>
            <textarea
              rows={3}
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder={t.aimNotePlaceholder}
              className="w-full p-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none resize-y"
            />
          </label>

          {/* Status */}
          <div className="space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.entryStatus}</span>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { val: 'not_done', label: t.aimPendingLabel },
                  { val: 'done', label: t.aimAchievedLabel },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setFormStatus(opt.val)}
                  className={`min-h-[48px] px-4 rounded-xl border text-base font-semibold transition-colors cursor-pointer ${
                    formStatus === opt.val
                      ? opt.val === 'done'
                        ? 'bg-done-soft border-done/40 text-done'
                        : 'bg-accent-soft border-accent/40 text-accent'
                      : 'bg-surface border-border-strong text-ink-secondary hover:bg-surface-subtle'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-base font-medium text-danger">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
