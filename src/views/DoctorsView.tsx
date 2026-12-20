import React, { useMemo, useState } from 'react';
import { ChevronRight, Phone, Plus, Stethoscope } from 'lucide-react';
import type { Doctor, Language } from '../types/models';
import { getStrings } from '../i18n/translations';
import { formatDate, formatPhoneHref, localizeDigits, sanitizePhoneInput } from '../utils/format';
import { SearchBar } from '../components/SearchBar';
import { ModalSheet } from '../components/ModalSheet';

interface DoctorsViewProps {
  lang: Language;
  doctors: Doctor[];
  insideHealth?: boolean;
  onOpenDoctor: (doctorId: string) => void;
  onAddDoctor: (
    data: Pick<Doctor, 'name' | 'specialty' | 'hospital' | 'phone' | 'address' | 'notes'>
  ) => Promise<Doctor>;
}

export const DoctorsView: React.FC<DoctorsViewProps> = ({
  lang,
  doctors,
  insideHealth = false,
  onOpenDoctor,
  onAddDoctor,
}) => {
  const t = getStrings(lang);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    specialty: '',
    hospital: '',
    phone: '',
    address: '',
    notes: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const query = search.trim().toLowerCase();
  const visibleDoctors = useMemo(() => {
    if (!query) return doctors;
    return doctors.filter((d, idx) => {
      const slotEn = `doctor ${d.defaultSlotLabel ?? idx + 1}`;
      return (
        slotEn.includes(query) ||
        d.name.toLowerCase().includes(query) ||
        d.specialty.toLowerCase().includes(query) ||
        d.hospital.toLowerCase().includes(query) ||
        d.phone.toLowerCase().includes(query) ||
        d.address.toLowerCase().includes(query) ||
        d.notes.toLowerCase().includes(query) ||
        (d.documents ?? []).some(
          (doc) =>
            doc.title.toLowerCase().includes(query) ||
            doc.note.toLowerCase().includes(query)
        ) ||
        (d.medicines ?? []).some(
          (med) =>
            med.name.toLowerCase().includes(query) ||
            med.dosage.toLowerCase().includes(query)
        )
      );
    });
  }, [doctors, query]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError(t.requiredField);
      return;
    }
    setSaving(true);
    try {
      const created = await onAddDoctor({
        name: form.name.trim(),
        specialty: form.specialty.trim(),
        hospital: form.hospital.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        notes: form.notes.trim(),
      });
      setModalOpen(false);
      setForm({ name: '', specialty: '', hospital: '', phone: '', address: '', notes: '' });
      onOpenDoctor(created.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink-muted">{t.personalTitle}</p>
          <h1 className="text-3xl font-bold text-ink">
            {insideHealth ? t.healthTitle : t.doctorsListTitle}
          </h1>
          {insideHealth && (
            <p className="mt-1 text-base text-ink-secondary">{t.doctorsSub}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>{t.addDoctor}</span>
        </button>
      </div>

      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t.searchDoctors}
        clearLabel={t.clearSearch}
      />

      {visibleDoctors.length === 0 ? (
        <div className="p-8 rounded-2xl bg-surface border border-border-hairline text-center text-base text-ink-muted">
          {t.noResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleDoctors.map((doc, idx) => {
            const slotNumber = doc.defaultSlotLabel ?? idx + 1;
            const title = doc.name || t.doctorSlot(slotNumber);
            const upcoming = [...doc.appointments]
              .filter((a) => a.date)
              .sort((a, b) => b.date.localeCompare(a.date))[0];
            const subtitle = [doc.specialty, doc.hospital].filter(Boolean).join(' · ');
            const docs = doc.documents ?? [];
            const rxCount = docs.filter((item) => item.type === 'prescription').length;
            const brCount = docs.filter((item) => item.type === 'blood_report').length;
            const medCount = (doc.medicines ?? []).length;
            const docsSummary = [
              medCount > 0 ? t.medicineCount(medCount) : null,
              rxCount > 0 ? t.prescriptionCount(rxCount) : null,
              brCount > 0 ? t.bloodReportCount(brCount) : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <div
                key={doc.id}
                className="p-5 rounded-2xl bg-surface border border-border-hairline flex flex-col justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onOpenDoctor(doc.id)}
                  className="text-left flex items-start justify-between gap-3 w-full group cursor-pointer"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-12 h-12 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
                      <Stethoscope className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-xl font-bold text-ink leading-snug truncate">
                        {title}
                      </h2>
                      <p className="mt-1 text-base text-ink-secondary truncate">
                        {subtitle || t.tapToFillDoctor}
                      </p>
                      {upcoming && (
                        <p className="mt-1.5 text-sm text-ink-muted tabular-nums">
                          {formatDate(upcoming.date, lang)}
                          {upcoming.note ? ` · ${upcoming.note}` : ''}
                        </p>
                      )}
                      {docsSummary && (
                        <p className="mt-1 text-sm text-accent font-medium tabular-nums">
                          {docsSummary}
                        </p>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    className="w-5 h-5 text-ink-muted group-hover:text-accent shrink-0 mt-1"
                    aria-hidden="true"
                  />
                </button>

                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border-hairline">
                  {doc.phone ? (
                    <a
                      href={formatPhoneHref(doc.phone)}
                      className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl bg-done-soft text-done font-semibold text-base hover:bg-done hover:text-white transition-colors tabular-nums"
                    >
                      <Phone className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {t.call} · {localizeDigits(doc.phone, lang)}
                      </span>
                    </a>
                  ) : (
                    <span className="text-sm text-ink-muted">{t.noPhoneAdded}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        title={t.addDoctor}
        onClose={() => setModalOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.doctorName} *</span>
            <input
              type="text"
              required
              placeholder={t.doctorNamePlaceholder}
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.specialtyLabel}</span>
              <input
                type="text"
                placeholder={t.specialtyPlaceholder}
                value={form.specialty}
                onChange={(e) => setForm((p) => ({ ...p, specialty: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.phoneLabel}</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: sanitizePhoneInput(e.target.value) }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none tabular-nums"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.hospitalLabel}</span>
            <input
              type="text"
              placeholder={t.hospitalPlaceholder}
              value={form.hospital}
              onChange={(e) => setForm((p) => ({ ...p, hospital: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.addressLabel}</span>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.notesLabel}</span>
            <textarea
              rows={3}
              placeholder={t.notesPlaceholder}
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
