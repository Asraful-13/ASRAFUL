import React, { useRef, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Droplet,
  Edit3,
  HeartPulse,
  Lock,
  Phone,
  Trash2,
  User,
} from 'lucide-react';
import type {
  AppScreen,
  AppSettings,
  BloodGroup,
  Language,
  PersonalInfo,
} from '../types/models';
import { getStrings } from '../i18n/translations';
import {
  BLOOD_GROUPS,
  compressPhotoToDataUrl,
  formatDate,
  formatPhoneHref,
  getAgeBreakdown,
  localizeDigits,
  sanitizePhoneInput,
} from '../utils/format';
import { ModalSheet } from '../components/ModalSheet';

interface PersonalInfoViewProps {
  lang: Language;
  personalInfo: PersonalInfo;
  doctorCount: number;
  rewardCount: number;
  periodCount: number;
  settings: AppSettings;
  onSavePersonalInfo: (info: Omit<PersonalInfo, 'id' | 'updatedAt'>) => Promise<void>;
  onNavigate: (screen: AppScreen) => void;
}

export const PersonalInfoView: React.FC<PersonalInfoViewProps> = ({
  lang,
  personalInfo,
  doctorCount,
  rewardCount,
  periodCount,
  settings,
  onSavePersonalInfo,
  onNavigate,
}) => {
  const t = getStrings(lang);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: personalInfo.name,
    dateOfBirth: personalInfo.dateOfBirth,
    phone: personalInfo.phone,
    address: personalInfo.address,
    bloodGroup: personalInfo.bloodGroup,
    photoDataUrl: personalInfo.photoDataUrl,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const openEdit = () => {
    setForm({
      name: personalInfo.name,
      dateOfBirth: personalInfo.dateOfBirth,
      phone: personalInfo.phone,
      address: personalInfo.address,
      bloodGroup: personalInfo.bloodGroup,
      photoDataUrl: personalInfo.photoDataUrl,
    });
    setError('');
    setEditing(true);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressPhotoToDataUrl(file);
      setForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
      setError('');
    } catch {
      setError(t.photoError);
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError(t.requiredField);
      return;
    }
    setSaving(true);
    try {
      await onSavePersonalInfo({
        name: form.name.trim(),
        dateOfBirth: form.dateOfBirth,
        phone: form.phone.trim(),
        address: form.address.trim(),
        bloodGroup: form.bloodGroup,
        photoDataUrl: form.photoDataUrl,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const healthLocked = settings.pinEnabled && settings.lockHealth;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-ink">{t.personalTitle}</h1>
        <button
          type="button"
          onClick={openEdit}
          className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Edit3 className="w-5 h-5" aria-hidden="true" />
          <span>{t.editDetails}</span>
        </button>
      </div>

      {/* Basic Details Card */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-border-hairline">
          <div className="w-24 h-24 rounded-2xl bg-accent-soft text-accent flex items-center justify-center overflow-hidden shrink-0">
            {personalInfo.photoDataUrl ? (
              <img
                src={personalInfo.photoDataUrl}
                alt={personalInfo.name || t.appName}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <User className="w-11 h-11" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold text-ink leading-snug">
              {personalInfo.name || t.notSet}
            </h2>
            <p className="mt-1 text-base text-ink-secondary tabular-nums">
              {personalInfo.bloodGroup
                ? `${t.bloodGroupLabel}: ${personalInfo.bloodGroup}`
                : `${t.bloodGroupLabel}: ${t.notSet}`}
            </p>
            {personalInfo.phone && (
              <a
                href={formatPhoneHref(personalInfo.phone)}
                className="mt-3 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                <span className="tabular-nums">{localizeDigits(personalInfo.phone, lang)}</span>
              </a>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 pt-6">
          <div>
            <dt className="text-sm font-medium text-ink-muted">{t.dobLabel}</dt>
            <dd className="mt-1 text-lg text-ink tabular-nums">
              {personalInfo.dateOfBirth ? formatDate(personalInfo.dateOfBirth, lang) : t.notSet}
            </dd>
            {(() => {
              const age = getAgeBreakdown(personalInfo.dateOfBirth);
              if (!age) return null;
              return (
                <p className="mt-0.5 text-sm font-medium text-accent tabular-nums">
                  {t.ageTotalDaysSummary(age.years, age.months, age.days, age.totalDays)}
                </p>
              );
            })()}
          </div>
          <div>
            <dt className="text-sm font-medium text-ink-muted">{t.phoneLabel}</dt>
            <dd className="mt-1 text-lg text-ink tabular-nums">
              {personalInfo.phone ? localizeDigits(personalInfo.phone, lang) : t.notSet}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-ink-muted">{t.bloodGroupLabel}</dt>
            <dd className="mt-1 text-lg text-ink">
              {personalInfo.bloodGroup || t.notSet}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-ink-muted">{t.addressLabel}</dt>
            <dd className="mt-1 text-lg text-ink leading-relaxed">
              {personalInfo.address || t.notSet}
            </dd>
          </div>
        </dl>
      </section>

      {/* Two Sub-sections: Health (Doctors & Reports) & Period Cycle */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-ink">{t.subSections}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'health' })}
            className="group text-left p-6 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 active:scale-[0.99] transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-done-soft text-done flex items-center justify-center shrink-0">
                <HeartPulse className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-ink">{t.healthTitle}</h3>
                <p className="mt-1 text-base text-ink-secondary">{t.healthSub}</p>
                <p className="mt-2 text-sm text-ink-muted flex items-center gap-1.5 tabular-nums flex-wrap">
                  <span>{localizeDigits(t.doctorCount(doctorCount), lang)}</span>
                  {healthLocked && (
                    <>
                      <span aria-hidden="true">·</span>
                      <Lock className="w-3.5 h-3.5 inline shrink-0" aria-hidden="true" />
                      <span>{t.protectedSection}</span>
                    </>
                  )}
                </p>
              </div>
            </div>
            <ChevronRight
              className="w-6 h-6 text-ink-muted group-hover:text-accent shrink-0"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'period-cycle' })}
            className="group text-left p-6 rounded-2xl bg-surface border border-border-hairline hover:border-[#B91C1C]/50 active:scale-[0.99] transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start gap-4 min-w-0">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: '#FDECEF', color: '#B91C1C' }}
              >
                <Droplet
                  className="w-7 h-7"
                  style={{ fill: '#B91C1C' }}
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-ink">{t.periodTitle}</h3>
                <p className="mt-1 text-base text-ink-secondary">{t.periodSub}</p>
                <p className="mt-2 text-sm text-ink-muted flex items-center gap-1.5 tabular-nums flex-wrap">
                  <span>{localizeDigits(t.periodDayCount(periodCount), lang)}</span>
                  {healthLocked && (
                    <>
                      <span aria-hidden="true">·</span>
                      <Lock className="w-3.5 h-3.5 inline shrink-0" aria-hidden="true" />
                      <span>{t.protectedSection}</span>
                    </>
                  )}
                </p>
              </div>
            </div>
            <ChevronRight
              className="w-6 h-6 text-ink-muted group-hover:text-[#B91C1C] shrink-0"
              aria-hidden="true"
            />
          </button>
        </div>
      </section>

      {/* Edit Modal */}
      <ModalSheet
        open={editing}
        title={t.editDetails}
        onClose={() => setEditing(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Photo Picker */}
          <div className="flex items-center gap-4 pb-4 border-b border-border-hairline">
            <div className="w-20 h-20 rounded-2xl bg-accent-soft text-accent flex items-center justify-center overflow-hidden shrink-0">
              {form.photoDataUrl ? (
                <img
                  src={form.photoDataUrl}
                  alt={form.name || t.photoLabel}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <User className="w-9 h-9" aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <Camera className="w-5 h-5" aria-hidden="true" />
                <span>{form.photoDataUrl ? t.changePhoto : t.uploadPhoto}</span>
              </button>
              {form.photoDataUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, photoDataUrl: '' }))}
                  className="inline-flex items-center gap-1.5 min-h-[46px] px-4 rounded-xl text-danger font-semibold text-base hover:bg-danger-soft transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>{t.removePhoto}</span>
                </button>
              )}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.nameLabel} *</span>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.dobLabel}</span>
              <input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setForm((prev) => ({ ...prev, dateOfBirth: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.bloodGroupLabel}</span>
              <select
                value={form.bloodGroup}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, bloodGroup: e.target.value as BloodGroup }))
                }
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              >
                <option value="">{t.selectBloodGroup}</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {(() => {
            const age = getAgeBreakdown(form.dateOfBirth);
            if (!age) return null;
            return (
              <p className="text-sm font-semibold text-accent bg-accent-soft px-3.5 py-2.5 rounded-xl tabular-nums">
                {t.ageTotalDaysSummary(age.years, age.months, age.days, age.totalDays)}
              </p>
            );
          })()}

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.phoneLabel}</span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: sanitizePhoneInput(e.target.value) }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none tabular-nums"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.addressLabel}</span>
            <textarea
              rows={3}
              value={form.address}
              onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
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
              onClick={() => setEditing(false)}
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
