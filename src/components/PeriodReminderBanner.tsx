import React from 'react';
import { Bell, Droplet, X } from 'lucide-react';
import type { Language } from '../types/models';
import { getStrings } from '../i18n/translations';
import { formatDate } from '../utils/format';

interface PeriodReminderBannerProps {
  lang: Language;
  nextPeriodDate: string;
  daysUntilNext: number;
  onDismiss: () => void;
  onOpenPeriodCycle?: () => void;
}

export const PeriodReminderBanner: React.FC<PeriodReminderBannerProps> = ({
  lang,
  nextPeriodDate,
  daysUntilNext,
  onDismiss,
  onOpenPeriodCycle,
}) => {
  const t = getStrings(lang);
  const formattedDate = formatDate(nextPeriodDate, lang);
  const isTomorrow = daysUntilNext === 1;
  const title = isTomorrow
    ? t.periodReminderBannerTomorrowTitle
    : t.periodReminderBannerTodayTitle;
  const desc = isTomorrow
    ? t.periodReminderBannerTomorrowDesc(formattedDate)
    : t.periodReminderBannerTodayDesc(formattedDate);

  return (
    <div
      role="status"
      aria-live="polite"
      className="p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center gap-4"
      style={{ backgroundColor: '#FDECEF', borderColor: '#F2C1C8' }}
    >
      <div className="flex items-start gap-3.5 flex-1 min-w-0">
        <div
          className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center shrink-0 relative border"
          style={{ borderColor: '#F2C1C8' }}
        >
          <Droplet
            className="w-6 h-6"
            style={{ color: '#B91C1C', fill: '#B91C1C' }}
            aria-hidden="true"
          />
          <Bell
            className="w-3.5 h-3.5 absolute -top-1 -right-1 rounded-full bg-white p-0.5"
            style={{ color: '#B91C1C' }}
            aria-hidden="true"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold leading-snug" style={{ color: '#7F1D1D' }}>
            {title}
          </p>
          <p className="mt-0.5 text-base leading-relaxed" style={{ color: '#991B1B' }}>
            {desc}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0 sm:self-center">
        {onOpenPeriodCycle && (
          <button
            type="button"
            onClick={onOpenPeriodCycle}
            className="min-h-[44px] px-4 rounded-xl text-white font-semibold text-base transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: '#B91C1C' }}
          >
            {t.periodReminderOpenBtn}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t.periodReminderDismissBtn}
          className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-white/80 hover:bg-white flex items-center justify-center gap-1.5 font-semibold text-sm border transition-colors cursor-pointer"
          style={{ color: '#7F1D1D', borderColor: '#F2C1C8' }}
        >
          <X className="w-4 h-4" aria-hidden="true" />
          <span className="sm:hidden">{t.periodReminderDismissBtn}</span>
        </button>
      </div>
    </div>
  );
};
