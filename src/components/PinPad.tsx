import React, { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import type { Language } from '../types/models';
import { getStrings } from '../i18n/translations';
import { localizeDigits } from '../utils/format';

interface PinPadProps {
  lang: Language;
  title: string;
  subtitle?: string;
  length: 4 | 6;
  error?: string;
  busy?: boolean;
  showBiometric?: boolean;
  onBiometric?: () => void;
  onComplete: (pin: string) => void;
  onCancel?: () => void;
  resetTrigger?: number;
  footerNote?: string;
}

export const PinPad: React.FC<PinPadProps> = ({
  lang,
  title,
  subtitle,
  length,
  error,
  busy = false,
  showBiometric = false,
  onBiometric,
  onComplete,
  onCancel,
  resetTrigger = 0,
  footerNote,
}) => {
  const [digits, setDigits] = useState('');
  const t = getStrings(lang);

  useEffect(() => {
    setDigits('');
  }, [resetTrigger, length]);

  useEffect(() => {
    if (error) {
      setDigits('');
    }
  }, [error]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (busy) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleErase();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleDigit = (d: string) => {
    if (busy || digits.length >= length) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === length) {
      window.setTimeout(() => {
        onComplete(next);
      }, 90);
    }
  };

  const handleErase = () => {
    if (busy) return;
    setDigits((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (busy) return;
    setDigits('');
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="w-full max-w-sm mx-auto flex flex-col items-center text-center py-2">
      <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent flex items-center justify-center mb-4">
        <Lock className="w-7 h-7" aria-hidden="true" />
      </div>

      <h2 className="text-2xl font-bold text-ink">{title}</h2>
      {subtitle && <p className="mt-1.5 text-base text-ink-secondary">{subtitle}</p>}

      <div
        className="flex items-center justify-center gap-4 my-6"
        aria-label={`${digits.length} of ${length} digits entered`}
      >
        {Array.from({ length }).map((_, idx) => {
          const filled = idx < digits.length;
          return (
            <span
              key={idx}
              className={`w-4 h-4 rounded-full border-2 transition-colors ${
                filled
                  ? 'bg-accent border-accent'
                  : 'bg-transparent border-border-strong'
              }`}
            />
          );
        })}
      </div>

      <div className="min-h-[28px] mb-3">
        {error ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : (
          <p className="text-sm text-ink-muted">{t.pinTooShort(length)}</p>
        )}
      </div>

      <div className="w-full grid grid-cols-3 gap-3">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            disabled={busy}
            onClick={() => handleDigit(k)}
            className="min-h-[64px] rounded-2xl bg-surface border border-border-hairline text-2xl font-semibold text-ink tabular-nums hover:bg-surface-subtle active:scale-[0.97] transition-transform cursor-pointer disabled:opacity-50"
          >
            {localizeDigits(k, lang)}
          </button>
        ))}

        <button
          type="button"
          disabled={busy}
          onClick={handleClear}
          className="min-h-[64px] rounded-2xl bg-surface-subtle text-sm font-semibold text-ink-secondary hover:bg-border-hairline active:scale-[0.97] transition-transform cursor-pointer disabled:opacity-50"
        >
          {t.clearKey}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => handleDigit('0')}
          className="min-h-[64px] rounded-2xl bg-surface border border-border-hairline text-2xl font-semibold text-ink tabular-nums hover:bg-surface-subtle active:scale-[0.97] transition-transform cursor-pointer disabled:opacity-50"
        >
          {localizeDigits('0', lang)}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={handleErase}
          aria-label={t.backKey}
          className="min-h-[64px] rounded-2xl bg-surface-subtle text-ink-secondary flex items-center justify-center hover:bg-border-hairline active:scale-[0.97] transition-transform cursor-pointer disabled:opacity-50"
        >
          <Delete className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>

      {showBiometric && onBiometric && (
        <button
          type="button"
          disabled={busy}
          onClick={onBiometric}
          className="mt-4 w-full min-h-[52px] flex items-center justify-center gap-2.5 rounded-xl border border-accent/35 bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer disabled:opacity-50"
        >
          <Fingerprint className="w-6 h-6" aria-hidden="true" />
          <span>{t.useFingerprint}</span>
        </button>
      )}

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="mt-3 min-h-[48px] px-6 rounded-xl text-base font-medium text-ink-secondary hover:bg-surface-subtle transition-colors cursor-pointer"
        >
          {t.cancel}
        </button>
      )}

      {footerNote && (
        <p className="mt-4 text-sm text-ink-muted leading-relaxed">{footerNote}</p>
      )}
    </div>
  );
};
