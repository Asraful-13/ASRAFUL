import React from 'react';
import {
  ChevronRight,
  Droplet,
  GraduationCap,
  HeartPulse,
  Landmark,
  Lock,
  Target,
  User,
  Users,
} from 'lucide-react';
import type { AppScreen, AppSettings, Language, PersonalInfo } from '../types/models';
import { getStrings } from '../i18n/translations';
import { localizeDigits } from '../utils/format';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { PeriodReminderBanner } from '../components/PeriodReminderBanner';

interface HomeViewProps {
  lang: Language;
  personalInfo: PersonalInfo;
  doctorCount: number;
  familyCount: number;
  bankCount: number;
  rewardCount: number;
  periodCount: number;
  educationCount: number;
  aimCount: number;
  settings: AppSettings;
  nextPeriodEstimate: { nextPeriodDate: string; daysUntilNext: number } | null;
  periodBannerDismissed: boolean;
  onDismissPeriodBanner: () => void;
  onLanguageChange: (lang: Language) => void;
  onNavigate: (screen: AppScreen) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  lang,
  personalInfo,
  doctorCount,
  familyCount,
  bankCount,
  rewardCount,
  periodCount,
  educationCount,
  aimCount,
  settings,
  nextPeriodEstimate,
  periodBannerDismissed,
  onDismissPeriodBanner,
  onLanguageChange,
  onNavigate,
}) => {
  const t = getStrings(lang);

  const personalMeta = [
    personalInfo.name || t.appName,
    personalInfo.bloodGroup ? `${t.bloodGroupLabel}: ${personalInfo.bloodGroup}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const bankLocked = settings.pinEnabled && settings.lockBank;
  const healthLocked = settings.pinEnabled && settings.lockHealth;

  return (
    <div className="space-y-8">
      {/* Calm Welcome Header + Instant Language Toggle */}
      <section className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-base text-ink-secondary">{t.homeGreeting}</p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink leading-tight mt-0.5">
            {t.appName}
          </h1>
          <p className="mt-1.5 text-base text-ink-secondary max-w-xl leading-relaxed">
            {t.tagline}
          </p>
        </div>

        <div
          className="inline-flex items-center self-start sm:self-end p-1 rounded-xl bg-surface-subtle border border-border-hairline shrink-0"
          role="group"
          aria-label={t.languageSection}
        >
          <button
            type="button"
            onClick={() => onLanguageChange('en')}
            className={`min-h-[44px] px-4 rounded-lg text-base font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              lang === 'en'
                ? 'bg-surface text-accent shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => onLanguageChange('bn')}
            className={`min-h-[44px] px-4 rounded-lg text-base font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              lang === 'bn'
                ? 'bg-surface text-accent shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            বাংলা
          </button>
        </div>
      </section>

      {/* 1-Day-Before Period Reminder Banner */}
      {settings.periodReminderEnabled &&
        !periodBannerDismissed &&
        nextPeriodEstimate &&
        (nextPeriodEstimate.daysUntilNext === 1 || nextPeriodEstimate.daysUntilNext === 0) && (
          <PeriodReminderBanner
            lang={lang}
            nextPeriodDate={nextPeriodEstimate.nextPeriodDate}
            daysUntilNext={nextPeriodEstimate.daysUntilNext}
            onDismiss={onDismissPeriodBanner}
            onOpenPeriodCycle={() => onNavigate({ name: 'period-cycle' })}
          />
        )}

      {/* Main 4 Large Section Cards */}
      <section
        aria-label={t.appName}
        className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5"
      >
        {/* 1. Personal Information */}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'personal' })}
          className="group text-left flex flex-col justify-between min-h-[168px] p-6 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-4 w-full">
            <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              {personalInfo.photoDataUrl ? (
                <img
                  src={personalInfo.photoDataUrl}
                  alt={personalInfo.name || t.appName}
                  className="w-14 h-14 rounded-2xl object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <User className="w-7 h-7" aria-hidden="true" />
              )}
            </div>
            <ChevronRight
              className="w-6 h-6 text-ink-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <h2 className="text-2xl font-bold text-ink leading-snug">
              {t.cardPersonalTitle}
            </h2>
            <p className="mt-1 text-base text-ink-secondary">{t.cardPersonalSub}</p>
            <p className="mt-2.5 text-sm text-ink-muted truncate">{personalMeta}</p>
          </div>
        </button>

        {/* 2. Family */}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'family' })}
          className="group text-left flex flex-col justify-between min-h-[168px] p-6 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-4 w-full">
            <div className="w-14 h-14 rounded-2xl bg-info-soft text-info flex items-center justify-center shrink-0">
              <Users className="w-7 h-7" aria-hidden="true" />
            </div>
            <ChevronRight
              className="w-6 h-6 text-ink-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <h2 className="text-2xl font-bold text-ink leading-snug">
              {t.cardFamilyTitle}
            </h2>
            <p className="mt-1 text-base text-ink-secondary">{t.cardFamilySub}</p>
            <p className="mt-2.5 text-sm text-ink-muted tabular-nums">
              {localizeDigits(t.memberCount(familyCount), lang)}
            </p>
          </div>
        </button>

        {/* 3. Bank Details */}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'bank' })}
          className="group text-left flex flex-col justify-between min-h-[168px] p-6 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-4 w-full">
            <div className="w-14 h-14 rounded-2xl bg-pending-soft text-pending flex items-center justify-center shrink-0">
              <Landmark className="w-7 h-7" aria-hidden="true" />
            </div>
            <ChevronRight
              className="w-6 h-6 text-ink-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <h2 className="text-2xl font-bold text-ink leading-snug">
              {t.cardBankTitle}
            </h2>
            <p className="mt-1 text-base text-ink-secondary">{t.cardBankSub}</p>
            <p className="mt-2.5 text-sm text-ink-muted flex items-center gap-1.5 tabular-nums">
              <span>{localizeDigits(t.accountCount(bankCount), lang)}</span>
              {bankLocked && (
                <>
                  <span aria-hidden="true">·</span>
                  <Lock className="w-3.5 h-3.5 inline shrink-0" aria-hidden="true" />
                  <span>{t.protectedSection}</span>
                </>
              )}
            </p>
          </div>
        </button>

        {/* 4. Education */}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'education' })}
          className="group text-left flex flex-col justify-between min-h-[168px] p-6 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-start justify-between gap-4 w-full">
            <div className="w-14 h-14 rounded-2xl bg-done-soft text-done flex items-center justify-center shrink-0">
              <GraduationCap className="w-7 h-7" aria-hidden="true" />
            </div>
            <ChevronRight
              className="w-6 h-6 text-ink-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <h2 className="text-2xl font-bold text-ink leading-snug">
              {t.cardEducationTitle}
            </h2>
            <p className="mt-1 text-base text-ink-secondary">{t.cardEducationSub}</p>
            <p className="mt-2.5 text-sm text-ink-muted tabular-nums">
              {localizeDigits(t.educationCount(educationCount), lang)}
            </p>
          </div>
        </button>

        {/* 5. Aim (Yearly & Monthly) */}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'aim' })}
          className="group sm:col-span-2 text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 min-h-[120px] p-6 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Target className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-2xl font-bold text-ink leading-snug">
                {t.cardAimTitle}
              </h2>
              <p className="mt-0.5 text-base text-ink-secondary">{t.cardAimSub}</p>
              <p className="mt-1.5 text-sm text-ink-muted tabular-nums">
                {localizeDigits(t.aimCount(aimCount), lang)}
              </p>
            </div>
          </div>
          <ChevronRight
            className="hidden sm:block w-6 h-6 text-ink-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </button>
      </section>

      {/* Quick Sub-section Access Row (Health & Doctors, Period Cycle) */}
      <section className="pt-2 border-t border-border-hairline">
        <p className="text-sm font-medium text-ink-muted mb-3">{t.subSections}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'health' })}
            className="flex items-center justify-between gap-3 min-h-[68px] px-5 py-3.5 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <HeartPulse className="w-6 h-6 text-done shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-lg font-semibold text-ink truncate">{t.quickHealth}</p>
                <p className="text-sm text-ink-muted truncate flex items-center gap-1.5 tabular-nums">
                  <span>{localizeDigits(t.doctorCount(doctorCount), lang)}</span>
                  {healthLocked && (
                    <Lock className="w-3.5 h-3.5 inline shrink-0" aria-hidden="true" />
                  )}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'period-cycle' })}
            className="flex items-center justify-between gap-3 min-h-[68px] px-5 py-3.5 rounded-2xl bg-surface border border-border-hairline hover:border-[#B91C1C]/50 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <Droplet
                className="w-6 h-6 shrink-0"
                style={{ color: '#B91C1C', fill: '#B91C1C' }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-lg font-semibold text-ink truncate">{t.quickPeriod}</p>
                <p className="text-sm text-ink-muted truncate flex items-center gap-1.5 tabular-nums">
                  <span>{localizeDigits(t.periodDayCount(periodCount), lang)}</span>
                  {healthLocked && (
                    <Lock className="w-3.5 h-3.5 inline shrink-0" aria-hidden="true" />
                  )}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Install prompt if browser supports PWA installation */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <p className="text-sm text-ink-muted leading-relaxed">{t.storageNote}</p>
        <PWAInstallButton lang={lang} />
      </div>
    </div>
  );
};
