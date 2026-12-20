import React, { useMemo, useState } from 'react';
import {
  Cake,
  Edit3,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { BloodGroup, FamilyMember, Language } from '../types/models';
import { getStrings } from '../i18n/translations';
import {
  BLOOD_GROUPS,
  downloadMemberVCard,
  formatDate,
  formatPhoneHref,
  formatSmsHref,
  formatWhatsAppHref,
  getAgeBreakdown,
  getBirthdayInfo,
  localizeDigits,
  sanitizePhoneInput,
  sanitizePickedPhone,
} from '../utils/format';
import { SearchBar } from '../components/SearchBar';
import { ModalSheet } from '../components/ModalSheet';

interface FamilyViewProps {
  lang: Language;
  members: FamilyMember[];
  onSaveMember: (
    member: Omit<FamilyMember, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }
  ) => Promise<void>;
  onDeleteRequest: (member: FamilyMember) => void;
}

type SortMode = 'name' | 'birthday';

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: string[],
      options?: { multiple?: boolean }
    ) => Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>>;
  };
}

export const FamilyView: React.FC<FamilyViewProps> = ({
  lang,
  members,
  onSaveMember,
  onDeleteRequest,
}) => {
  const t = getStrings(lang);
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyMember | null>(null);
  const [form, setForm] = useState({
    name: '',
    relation: '',
    dateOfBirth: '',
    phone: '',
    altPhone: '',
    email: '',
    bloodGroup: '' as BloodGroup,
    notes: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const supportsContactPicker =
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof (navigator as NavigatorWithContacts).contacts?.select === 'function';

  const membersWithBirthday = useMemo(
    () =>
      members.map((m) => ({
        member: m,
        birthday: getBirthdayInfo(m.dateOfBirth),
        age: getAgeBreakdown(m.dateOfBirth),
      })),
    [members]
  );

  const formAge = useMemo(() => getAgeBreakdown(form.dateOfBirth), [form.dateOfBirth]);

  const upcomingBirthdays = useMemo(
    () =>
      membersWithBirthday
        .filter((item) => item.birthday && item.birthday.daysUntil <= 7)
        .sort((a, b) => (a.birthday?.daysUntil ?? 999) - (b.birthday?.daysUntil ?? 999)),
    [membersWithBirthday]
  );

  const query = search.trim().toLowerCase();
  const visibleItems = useMemo(() => {
    const filtered = !query
      ? membersWithBirthday
      : membersWithBirthday.filter(({ member: m }) =>
          [m.name, m.relation, m.bloodGroup, m.phone, m.altPhone ?? '', m.email ?? '', m.notes]
            .join(' ')
            .toLowerCase()
            .includes(query)
        );

    const list = [...filtered];
    if (sortMode === 'birthday') {
      list.sort((a, b) => {
        if (a.birthday && b.birthday) {
          return a.birthday.daysUntil - b.birthday.daysUntil;
        }
        if (a.birthday && !b.birthday) return -1;
        if (!a.birthday && b.birthday) return 1;
        return a.member.name.localeCompare(b.member.name);
      });
    } else {
      list.sort((a, b) => a.member.name.localeCompare(b.member.name));
    }
    return list;
  }, [membersWithBirthday, query, sortMode]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: '',
      relation: '',
      dateOfBirth: '',
      phone: '',
      altPhone: '',
      email: '',
      bloodGroup: '',
      notes: '',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (member: FamilyMember) => {
    setEditing(member);
    setForm({
      name: member.name,
      relation: member.relation,
      dateOfBirth: member.dateOfBirth,
      phone: member.phone,
      altPhone: member.altPhone ?? '',
      email: member.email ?? '',
      bloodGroup: member.bloodGroup,
      notes: member.notes,
    });
    setError('');
    setModalOpen(true);
  };

  const handlePickContact = async () => {
    setError('');
    try {
      const contactsApi = (navigator as NavigatorWithContacts).contacts;
      if (!contactsApi) return;
      const selected = await contactsApi.select(['name', 'tel', 'email'], { multiple: false });
      const first = selected?.[0];
      if (!first) return;
      setForm((prev) => ({
        ...prev,
        name: prev.name || first.name?.[0] || '',
        phone: first.tel?.[0] ? sanitizePickedPhone(first.tel[0]) : prev.phone,
        altPhone: first.tel?.[1] ? sanitizePickedPhone(first.tel[1]) : prev.altPhone,
        email: first.email?.[0] || prev.email,
      }));
    } catch {
      setError(t.pickContactFailed);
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
      await onSaveMember({
        id: editing?.id,
        createdAt: editing?.createdAt,
        name: form.name.trim(),
        relation: form.relation.trim(),
        dateOfBirth: form.dateOfBirth,
        phone: form.phone.trim(),
        altPhone: form.altPhone.trim(),
        email: form.email.trim(),
        bloodGroup: form.bloodGroup,
        notes: form.notes.trim(),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const getBirthdayText = (daysUntil: number) => {
    if (daysUntil === 0) return t.birthdayToday;
    if (daysUntil === 1) return t.birthdayTomorrow;
    return t.birthdayInDays(daysUntil);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t.familyTitle}</h1>
          <p className="mt-1 text-base text-ink-secondary tabular-nums">
            {localizeDigits(t.memberCount(members.length), lang)}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>{t.addMember}</span>
        </button>
      </div>

      {/* Upcoming Birthdays Highlight (within 7 days) */}
      {upcomingBirthdays.length > 0 && (
        <section className="p-4 sm:p-5 rounded-2xl bg-pending-soft border border-pending/25 space-y-3">
          <h2 className="text-lg font-bold text-pending flex items-center gap-2">
            <Cake className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{t.upcomingBirthdaysTitle}</span>
          </h2>
          <div className="divide-y divide-pending/15">
            {upcomingBirthdays.map(({ member, birthday }) => {
              if (!birthday) return null;
              return (
                <div
                  key={member.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-base font-bold text-ink">
                      {member.name}
                      {member.relation ? ` · ${member.relation}` : ''}
                    </p>
                    <p className="text-sm text-ink-secondary tabular-nums">
                      {getBirthdayText(birthday.daysUntil)}
                      {birthday.nextAge ? ` · ${t.turnsAge(birthday.nextAge)}` : ''}
                    </p>
                  </div>
                  {member.phone && (
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={formatWhatsAppHref(member.phone, t.wishHappyBirthday(member.name))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-done-soft text-done border border-done/30 font-semibold text-sm hover:bg-done hover:text-white transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        <span>{t.whatsappBtn}</span>
                      </a>
                      <a
                        href={formatSmsHref(member.phone, t.wishHappyBirthday(member.name))}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-surface text-pending border border-pending/30 font-semibold text-sm hover:bg-pending hover:text-white transition-colors"
                      >
                        <MessageSquare className="w-4 h-4" aria-hidden="true" />
                        <span>{t.wishBtn}</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Search + Sort Switch (By Name / Birthday-wise) */}
      {members.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder={t.searchFamily}
              clearLabel={t.clearSearch}
            />
          </div>
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-subtle border border-border-hairline shrink-0"
            role="group"
            aria-label={t.familySortBirthday}
          >
            <button
              type="button"
              onClick={() => setSortMode('name')}
              className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                sortMode === 'name'
                  ? 'bg-surface text-accent shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {t.familySortName}
            </button>
            <button
              type="button"
              onClick={() => setSortMode('birthday')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                sortMode === 'birthday'
                  ? 'bg-surface text-accent shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Cake className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.familySortBirthday}</span>
            </button>
          </div>
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="p-10 rounded-2xl bg-surface border border-border-hairline text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-info-soft text-info flex items-center justify-center">
            <Users className="w-7 h-7" aria-hidden="true" />
          </div>
          <p className="text-lg text-ink-secondary max-w-md mx-auto leading-relaxed">
            {query ? t.noResults : t.noFamilyMembers}
          </p>
          {!query && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>{t.addMember}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleItems.map(({ member, birthday, age }) => {
            const metaLine = [
              member.relation || null,
              member.bloodGroup ? `${t.bloodGroupLabel}: ${member.bloodGroup}` : null,
            ]
              .filter(Boolean)
              .join(' · ');

            const hasAnyContact = !!(member.phone || member.altPhone || member.email);

            return (
              <article
                key={member.id}
                className="p-5 rounded-2xl bg-surface border border-border-hairline flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div>
                    <h2 className="text-2xl font-bold text-ink leading-snug">{member.name}</h2>
                    {metaLine && (
                      <p className="mt-1 text-base text-ink-secondary">{metaLine}</p>
                    )}
                  </div>

                  {member.dateOfBirth ? (
                    <div className="space-y-0.5">
                      <p className="text-base text-ink-secondary tabular-nums">
                        <span className="text-ink-muted">{t.dobLabel}: </span>
                        {formatDate(member.dateOfBirth, lang)}
                      </p>
                      {age && (
                        <p className="text-sm font-medium text-ink-secondary tabular-nums">
                          {t.ageTotalDaysSummary(age.years, age.months, age.days, age.totalDays)}
                        </p>
                      )}
                      {birthday && (
                        <p
                          className={`text-sm font-semibold flex items-center gap-1.5 tabular-nums ${
                            birthday.daysUntil <= 7 ? 'text-pending' : 'text-accent'
                          }`}
                        >
                          <Cake className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>
                            {getBirthdayText(birthday.daysUntil)}
                            {birthday.nextAge ? ` · ${t.turnsAge(birthday.nextAge)}` : ''}
                          </span>
                        </p>
                      )}
                    </div>
                  ) : (
                    sortMode === 'birthday' && (
                      <p className="text-sm text-ink-muted">{t.noDobAdded}</p>
                    )
                  )}

                  {member.phone && (
                    <p className="text-base text-ink-secondary tabular-nums">
                      <span className="text-ink-muted">{t.phoneLabel}: </span>
                      {localizeDigits(member.phone, lang)}
                    </p>
                  )}

                  {member.altPhone && (
                    <p className="text-base text-ink-secondary tabular-nums">
                      <span className="text-ink-muted">{t.altPhoneLabel}: </span>
                      {localizeDigits(member.altPhone, lang)}
                    </p>
                  )}

                  {member.email && (
                    <p className="text-base text-ink-secondary break-all">
                      <span className="text-ink-muted">{t.emailLabel}: </span>
                      {member.email}
                    </p>
                  )}

                  {member.notes && (
                    <p className="text-base text-ink-secondary leading-relaxed whitespace-pre-wrap pt-1">
                      {member.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border-hairline">
                  {member.phone && (
                    <a
                      href={formatPhoneHref(member.phone)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-done-soft text-done font-semibold text-sm hover:bg-done hover:text-white transition-colors"
                    >
                      <Phone className="w-4 h-4" aria-hidden="true" />
                      <span>{t.call}</span>
                    </a>
                  )}
                  {member.phone && (
                    <a
                      href={formatWhatsAppHref(member.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-[#E8F6EE] text-[#15803D] border border-[#B7E2C9] font-semibold text-sm hover:bg-[#15803D] hover:text-white transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>{t.whatsappBtn}</span>
                    </a>
                  )}
                  {member.phone && (
                    <a
                      href={formatSmsHref(member.phone)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-info-soft text-info font-semibold text-sm hover:bg-info hover:text-white transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" aria-hidden="true" />
                      <span>{t.messageBtn}</span>
                    </a>
                  )}
                  {hasAnyContact && (
                    <button
                      type="button"
                      onClick={() => downloadMemberVCard(member)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-accent-soft text-accent font-semibold text-sm hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      <span>{t.saveContactBtn}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(member)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-surface-subtle text-ink font-semibold text-sm hover:bg-border-hairline transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(member)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-danger font-semibold text-sm hover:bg-danger-soft transition-colors cursor-pointer"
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
        title={editing ? t.editMember : t.addMember}
        onClose={() => setModalOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {supportsContactPicker && (
            <button
              type="button"
              onClick={handlePickContact}
              className="w-full min-h-[48px] px-4 rounded-xl border border-accent/40 bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-5 h-5" aria-hidden="true" />
              <span>{t.pickFromContacts}</span>
            </button>
          )}

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.nameLabel} *</span>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.relationLabel}</span>
            <input
              type="text"
              placeholder={t.relationPlaceholder}
              value={form.relation}
              onChange={(e) => setForm((p) => ({ ...p, relation: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.dobLabel}</span>
              <input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setForm((p) => ({ ...p, dateOfBirth: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.bloodGroupLabel}</span>
              <select
                value={form.bloodGroup}
                onChange={(e) => setForm((p) => ({ ...p, bloodGroup: e.target.value as BloodGroup }))}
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

          {formAge && (
            <p className="text-sm font-semibold text-accent bg-accent-soft px-3.5 py-2.5 rounded-xl tabular-nums">
              {t.ageTotalDaysSummary(formAge.years, formAge.months, formAge.days, formAge.totalDays)}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">
                {t.altPhoneLabel}{' '}
                <span className="text-sm font-normal text-ink-muted">({t.optional})</span>
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.altPhone}
                onChange={(e) => setForm((p) => ({ ...p, altPhone: sanitizePhoneInput(e.target.value) }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none tabular-nums"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">
              {t.emailLabel}{' '}
              <span className="text-sm font-normal text-ink-muted">({t.optional})</span>
            </span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.notesLabel}</span>
            <textarea
              rows={3}
              placeholder={t.familyNotesPlaceholder}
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
