import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Landmark,
  Plus,
  Trash2,
} from 'lucide-react';
import type { BankAccount, BankAccountType, Language } from '../types/models';
import { getStrings } from '../i18n/translations';
import { BANK_ACCOUNT_TYPES, localizeDigits } from '../utils/format';
import { maskAccountNumber } from '../utils/security';
import { SearchBar } from '../components/SearchBar';
import { ModalSheet } from '../components/ModalSheet';

interface BankViewProps {
  lang: Language;
  accounts: BankAccount[];
  onSaveAccount: (
    account: Omit<BankAccount, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }
  ) => Promise<void>;
  onDeleteRequest: (account: BankAccount) => void;
  onNotify: (msg: string) => void;
}

export const BankView: React.FC<BankViewProps> = ({
  lang,
  accounts,
  onSaveAccount,
  onDeleteRequest,
  onNotify,
}) => {
  const t = getStrings(lang);
  const [search, setSearch] = useState('');
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [form, setForm] = useState({
    bankName: '',
    branch: '',
    accountHolderName: '',
    accountNumber: '',
    accountType: 'savings' as BankAccountType,
    notes: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const query = search.trim().toLowerCase();
  const visibleAccounts = useMemo(() => {
    if (!query) return accounts;
    return accounts.filter((a) => {
      const typeLabel = t.accountTypes[a.accountType].toLowerCase();
      return (
        a.bankName.toLowerCase().includes(query) ||
        a.branch.toLowerCase().includes(query) ||
        a.accountHolderName.toLowerCase().includes(query) ||
        typeLabel.includes(query) ||
        a.notes.toLowerCase().includes(query)
      );
    });
  }, [accounts, query, t.accountTypes]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (account: BankAccount) => {
    if (!account.accountNumber) return;
    try {
      await navigator.clipboard.writeText(account.accountNumber);
      setCopiedId(account.id);
      onNotify(t.copied);
      window.setTimeout(() => setCopiedId((prev) => (prev === account.id ? null : prev)), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const openAdd = () => {
    setEditing(null);
    setForm({
      bankName: '',
      branch: '',
      accountHolderName: '',
      accountNumber: '',
      accountType: 'savings',
      notes: '',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (acc: BankAccount) => {
    setEditing(acc);
    setForm({
      bankName: acc.bankName,
      branch: acc.branch,
      accountHolderName: acc.accountHolderName,
      accountNumber: acc.accountNumber,
      accountType: acc.accountType,
      notes: acc.notes,
    });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.bankName.trim()) {
      setError(t.requiredField);
      return;
    }
    setSaving(true);
    try {
      await onSaveAccount({
        id: editing?.id,
        createdAt: editing?.createdAt,
        bankName: form.bankName.trim(),
        branch: form.branch.trim(),
        accountHolderName: form.accountHolderName.trim(),
        accountNumber: form.accountNumber.trim(),
        accountType: form.accountType,
        notes: form.notes.trim(),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t.bankTitle}</h1>
          <p className="mt-1 text-base text-ink-secondary tabular-nums">
            {localizeDigits(t.accountCount(accounts.length), lang)} · {t.accountNumberHiddenNote}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>{t.addAccount}</span>
        </button>
      </div>

      {accounts.length > 0 && (
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={t.searchBank}
          clearLabel={t.clearSearch}
        />
      )}

      {visibleAccounts.length === 0 ? (
        <div className="p-10 rounded-2xl bg-surface border border-border-hairline text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-pending-soft text-pending flex items-center justify-center">
            <Landmark className="w-7 h-7" aria-hidden="true" />
          </div>
          <p className="text-lg text-ink-secondary max-w-md mx-auto leading-relaxed">
            {query ? t.noResults : t.noBankAccounts}
          </p>
          {!query && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>{t.addAccount}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleAccounts.map((acc) => {
            const revealed = revealedIds.has(acc.id);
            const subLine = [acc.branch || null, t.accountTypes[acc.accountType]]
              .filter(Boolean)
              .join(' · ');

            return (
              <article
                key={acc.id}
                className="p-6 rounded-2xl bg-surface border border-border-hairline flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div>
                    <h2 className="text-2xl font-bold text-ink leading-snug">{acc.bankName}</h2>
                    {subLine && (
                      <p className="mt-1 text-base text-ink-secondary">{subLine}</p>
                    )}
                  </div>

                  {acc.accountHolderName && (
                    <div>
                      <p className="text-sm font-medium text-ink-muted">{t.accountHolderLabel}</p>
                      <p className="text-lg font-medium text-ink mt-0.5">
                        {acc.accountHolderName}
                      </p>
                    </div>
                  )}

                  {/* Masked Account Number Row */}
                  <div className="pt-3 border-t border-border-hairline">
                    <p className="text-sm font-medium text-ink-muted">{t.accountNumberLabel}</p>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
                      <p className="font-mono text-xl font-semibold tracking-wider text-ink tabular-nums break-all">
                        {maskAccountNumber(acc.accountNumber, revealed)}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleReveal(acc.id)}
                          aria-pressed={revealed}
                          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {revealed ? (
                            <>
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                              <span>{t.hide}</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4" aria-hidden="true" />
                              <span>{t.show}</span>
                            </>
                          )}
                        </button>
                        {revealed && acc.accountNumber && (
                          <button
                            type="button"
                            onClick={() => handleCopy(acc)}
                            aria-label={t.copy}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-surface-subtle text-ink font-semibold text-base hover:bg-border-hairline transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {copiedId === acc.id ? (
                              <Check className="w-4 h-4 text-done" aria-hidden="true" />
                            ) : (
                              <Copy className="w-4 h-4" aria-hidden="true" />
                            )}
                            <span>{copiedId === acc.id ? t.copied : t.copy}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {acc.notes && (
                    <p className="text-base text-ink-secondary leading-relaxed whitespace-pre-wrap">
                      {acc.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border-hairline">
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-surface-subtle text-ink font-semibold text-base hover:bg-border-hairline transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(acc)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-danger font-semibold text-base hover:bg-danger-soft transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>{t.delete}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        title={editing ? t.editAccount : t.addAccount}
        onClose={() => setModalOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.bankNameLabel} *</span>
            <input
              type="text"
              required
              placeholder={t.bankNamePlaceholder}
              value={form.bankName}
              onChange={(e) => setForm((p) => ({ ...p, bankName: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.branchLabel}</span>
              <input
                type="text"
                placeholder={t.branchPlaceholder}
                value={form.branch}
                onChange={(e) => setForm((p) => ({ ...p, branch: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.accountTypeLabel}</span>
              <select
                value={form.accountType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, accountType: e.target.value as BankAccountType }))
                }
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              >
                {BANK_ACCOUNT_TYPES.map((typeKey) => (
                  <option key={typeKey} value={typeKey}>
                    {t.accountTypes[typeKey]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.accountHolderLabel}</span>
            <input
              type="text"
              value={form.accountHolderName}
              onChange={(e) => setForm((p) => ({ ...p, accountHolderName: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.accountNumberLabel}</span>
            <input
              type="text"
              placeholder={t.accountNumberPlaceholder}
              value={form.accountNumber}
              onChange={(e) => setForm((p) => ({ ...p, accountNumber: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface font-mono text-base text-ink focus:border-accent focus:outline-none tabular-nums"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.notesLabel}</span>
            <textarea
              rows={3}
              placeholder={t.bankNotesPlaceholder}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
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
