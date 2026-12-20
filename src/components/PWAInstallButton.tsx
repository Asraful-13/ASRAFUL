import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/models';
import { getStrings } from '../i18n/translations';
import { ModalSheet } from './ModalSheet';

interface PWAInstallButtonProps {
  lang: Language;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang, fullWidth = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = getStrings(lang);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2.5 min-h-[48px] px-5 py-3 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Download className="w-5 h-5" aria-hidden="true" />
        <span>{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2.5 min-h-[48px] px-5 py-3 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <Download className="w-5 h-5" aria-hidden="true" />
          <span>{t.installApp}</span>
        </button>

        <ModalSheet
          open={showIOSGuide}
          title={t.installIosTitle}
          onClose={() => setShowIOSGuide(false)}
          closeLabel={t.close}
        >
          <div className="space-y-4 text-base text-ink-secondary leading-relaxed">
            <p>1. {t.installIosStep1}</p>
            <p>2. {t.installIosStep2}</p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-ink font-semibold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              {t.close}
            </button>
          </div>
        </ModalSheet>
      </>
    );
  }

  return null;
};
