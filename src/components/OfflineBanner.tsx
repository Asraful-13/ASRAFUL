import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { Language } from '../types/models';
import { getStrings } from '../i18n/translations';

export const OfflineBanner: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  const t = getStrings(lang);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-40 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-pending-soft border border-pending/25 text-pending text-sm font-medium shadow-sm"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{t.offlineReady}</span>
    </div>
  );
};
