import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Download,
  Fingerprint,
  Globe,
  HardDrive,
  Lock,
  ShieldCheck,
  Type,
  Upload,
} from 'lucide-react';
import type { NotificationStatus } from '../utils/notifications';
import type {
  AppSettings,
  BackupPayload,
  Language,
  TextSize,
} from '../types/models';
import { getStrings } from '../i18n/translations';
import { formatDateTime, getTodayIso, localizeDigits, downloadJsonFile } from '../utils/format';
import { buildBackupPayload, validateBackupPayload } from '../db/localDb';
import {
  generateSalt,
  hashPin,
  isBiometricSupported,
  registerBiometricCredential,
  verifyPin,
} from '../utils/security';
import { ModalSheet } from '../components/ModalSheet';
import { PinPad } from '../components/PinPad';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface SettingsViewProps {
  lang: Language;
  settings: AppSettings;
  userName: string;
  notificationStatus: NotificationStatus;
  onUpdateSettings: (next: Omit<AppSettings, 'id' | 'updatedAt'>) => Promise<void>;
  onTogglePeriodReminder: (enabled: boolean) => Promise<void>;
  onEnableNotifications: () => Promise<void>;
  onSendTestReminder: () => Promise<void>;
  onRestoreBackup: (payload: BackupPayload, mode: 'replace' | 'merge') => Promise<void>;
  onNotify: (msg: string) => void;
  onLockNow: () => void;
}

type PinFlow =
  | null
  | { mode: 'setup'; step: 'choose-length' | 'enter' | 'confirm'; length: 4 | 6; firstPin: string }
  | { mode: 'change'; step: 'verify' | 'choose-length' | 'enter' | 'confirm'; length: 4 | 6; firstPin: string }
  | { mode: 'remove'; step: 'verify' };

export const SettingsView: React.FC<SettingsViewProps> = ({
  lang,
  settings,
  userName,
  notificationStatus,
  onUpdateSettings,
  onTogglePeriodReminder,
  onEnableNotifications,
  onSendTestReminder,
  onRestoreBackup,
  onNotify,
  onLockNow,
}) => {
  const t = getStrings(lang);
  const [pinFlow, setPinFlow] = useState<PinFlow>(null);
  const [pinError, setPinError] = useState('');
  const [pinResetKey, setPinResetKey] = useState(0);
  const [biometricAvailable, setBiometricAvailable] = useState<boolean | null>(null);
  const [biometricMsg, setBiometricMsg] = useState('');
  const [restoreCandidate, setRestoreCandidate] = useState<BackupPayload | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isBiometricSupported().then(setBiometricAvailable);
  }, []);

  const updatePartial = (patch: Partial<Omit<AppSettings, 'id' | 'updatedAt'>>) => {
    const { id: _id, updatedAt: _u, ...base } = settings;
    return onUpdateSettings({ ...base, ...patch });
  };

  const handlePinComplete = async (entered: string) => {
    if (!pinFlow) return;
    setPinError('');

    if (pinFlow.mode === 'setup') {
      if (pinFlow.step === 'enter') {
        setPinFlow({ ...pinFlow, step: 'confirm', firstPin: entered });
        setPinResetKey((k) => k + 1);
      } else if (pinFlow.step === 'confirm') {
        if (entered !== pinFlow.firstPin) {
          setPinError(t.pinMismatch);
          setPinFlow({ ...pinFlow, step: 'enter', firstPin: '' });
          setPinResetKey((k) => k + 1);
          return;
        }
        setBusy(true);
        try {
          const salt = generateSalt();
          const hash = await hashPin(entered, salt);
          await updatePartial({
            pinEnabled: true,
            pinSalt: salt,
            pinHash: hash,
            pinLength: pinFlow.length,
          });
          setPinFlow(null);
          onNotify(t.pinSaved);
        } finally {
          setBusy(false);
        }
      }
      return;
    }

    if (pinFlow.mode === 'change') {
      if (pinFlow.step === 'verify') {
        const ok = await verifyPin(entered, settings.pinSalt, settings.pinHash);
        if (!ok) {
          setPinError(t.pinIncorrect);
          setPinResetKey((k) => k + 1);
          return;
        }
        setPinFlow({ ...pinFlow, step: 'choose-length' });
        setPinResetKey((k) => k + 1);
      } else if (pinFlow.step === 'enter') {
        setPinFlow({ ...pinFlow, step: 'confirm', firstPin: entered });
        setPinResetKey((k) => k + 1);
      } else if (pinFlow.step === 'confirm') {
        if (entered !== pinFlow.firstPin) {
          setPinError(t.pinMismatch);
          setPinFlow({ ...pinFlow, step: 'enter', firstPin: '' });
          setPinResetKey((k) => k + 1);
          return;
        }
        setBusy(true);
        try {
          const salt = generateSalt();
          const hash = await hashPin(entered, salt);
          await updatePartial({
            pinEnabled: true,
            pinSalt: salt,
            pinHash: hash,
            pinLength: pinFlow.length,
          });
          setPinFlow(null);
          onNotify(t.pinSaved);
        } finally {
          setBusy(false);
        }
      }
      return;
    }

    if (pinFlow.mode === 'remove') {
      const ok = await verifyPin(entered, settings.pinSalt, settings.pinHash);
      if (!ok) {
        setPinError(t.pinIncorrect);
        setPinResetKey((k) => k + 1);
        return;
      }
      await updatePartial({
        pinEnabled: false,
        pinSalt: '',
        pinHash: '',
        biometricEnabled: false,
        biometricCredentialId: '',
        lockAppOnLaunch: false,
      });
      setPinFlow(null);
      onNotify(t.pinRemoved);
    }
  };

  const handleToggleBiometric = async () => {
    setBiometricMsg('');
    if (settings.biometricEnabled) {
      await updatePartial({ biometricEnabled: false, biometricCredentialId: '' });
      return;
    }
    try {
      const credId = await registerBiometricCredential(userName);
      await updatePartial({ biometricEnabled: true, biometricCredentialId: credId });
      onNotify(t.biometricEnabledNote);
    } catch {
      setBiometricMsg(t.biometricFailed);
    }
  };

  const handleExport = async () => {
    const payload = await buildBackupPayload();
    const filename = `itika-parvin-backup-${getTodayIso()}.json`;
    downloadJsonFile(payload, filename);
    onNotify(t.backupExported);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoreError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateBackupPayload(parsed);
      setRestoreCandidate(validated);
    } catch {
      setRestoreError(t.restoreInvalid);
    }
  };

  const handleConfirmRestore = async (mode: 'replace' | 'merge') => {
    if (!restoreCandidate) return;
    setBusy(true);
    try {
      await onRestoreBackup(restoreCandidate, mode);
      setRestoreCandidate(null);
      onNotify(t.restoreSuccess);
    } finally {
      setBusy(false);
    }
  };

  const pinModalTitle = () => {
    if (!pinFlow) return '';
    if (pinFlow.mode === 'remove') return t.removePin;
    if (pinFlow.step === 'verify') return t.enterCurrentPin;
    if (pinFlow.step === 'choose-length') return t.pinLengthLabel;
    if (pinFlow.step === 'enter') return t.createPinTitle;
    return t.confirmPinTitle;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-ink">{t.settingsTitle}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Language & Text Size */}
        <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-6">
          <div className="space-y-3">
            <h2 className="text-xl font-bold text-ink flex items-center gap-2.5">
              <Globe className="w-5 h-5 text-accent" aria-hidden="true" />
              <span>{t.languageSection}</span>
            </h2>
            <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-surface-subtle">
              <button
                type="button"
                onClick={() => updatePartial({ language: 'en' })}
                className={`min-h-[50px] px-3 rounded-lg text-base font-semibold transition-colors cursor-pointer ${
                  settings.language === 'en'
                    ? 'bg-surface text-accent shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {t.englishLabel}
              </button>
              <button
                type="button"
                onClick={() => updatePartial({ language: 'bn' })}
                className={`min-h-[50px] px-3 rounded-lg text-base font-semibold transition-colors cursor-pointer ${
                  settings.language === 'bn'
                    ? 'bg-surface text-accent shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {t.bengaliLabel}
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-border-hairline space-y-3">
            <h2 className="text-xl font-bold text-ink flex items-center gap-2.5">
              <Type className="w-5 h-5 text-accent" aria-hidden="true" />
              <span>{t.textSizeSection}</span>
            </h2>
            <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-surface-subtle">
              {(['normal', 'large'] as TextSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updatePartial({ textSize: sz })}
                  className={`min-h-[50px] px-3 rounded-lg text-base font-semibold transition-colors cursor-pointer ${
                    settings.textSize === sz
                      ? 'bg-surface text-accent shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {sz === 'normal' ? t.textNormal : t.textLarge}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-5 border-t border-border-hairline space-y-3">
            <div className="flex items-start gap-3">
              <HardDrive className="w-5 h-5 text-ink-muted shrink-0 mt-1" aria-hidden="true" />
              <p className="text-base text-ink-secondary leading-relaxed">{t.storageNote}</p>
            </div>
            <PWAInstallButton lang={lang} fullWidth />
          </div>
        </section>

        {/* Security Lock */}
        <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-ink flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-accent" aria-hidden="true" />
                <span>{t.securitySection}</span>
              </h2>
              <p className="mt-1 text-base text-ink-secondary leading-relaxed">
                {t.securityDesc}
              </p>
            </div>
          </div>

          <p className="text-base font-semibold text-ink">
            {settings.pinEnabled ? t.pinStatusOn : t.pinStatusOff}
          </p>

          {!settings.pinEnabled ? (
            <button
              type="button"
              onClick={() => {
                setPinError('');
                setPinFlow({ mode: 'setup', step: 'choose-length', length: 4, firstPin: '' });
              }}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <Lock className="w-5 h-5" aria-hidden="true" />
              <span>{t.setPin}</span>
            </button>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPinError('');
                    setPinFlow({ mode: 'change', step: 'verify', length: settings.pinLength, firstPin: '' });
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  {t.changePin}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPinError('');
                    setPinFlow({ mode: 'remove', step: 'verify' });
                  }}
                  className="min-h-[48px] px-4 rounded-xl border border-danger/35 text-danger font-semibold text-base hover:bg-danger-soft transition-colors cursor-pointer"
                >
                  {t.removePin}
                </button>
              </div>

              <button
                type="button"
                onClick={onLockNow}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-surface-subtle text-ink font-semibold text-base hover:bg-border-hairline transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>{t.lockNow}</span>
              </button>

              {/* Lock Scope Toggles */}
              <div className="pt-3 border-t border-border-hairline divide-y divide-border-hairline">
                {(
                  [
                    { key: 'lockBank', label: t.lockBankToggle, checked: settings.lockBank },
                    { key: 'lockHealth', label: t.lockHealthToggle, checked: settings.lockHealth },
                    { key: 'lockAppOnLaunch', label: t.lockAppToggle, checked: settings.lockAppOnLaunch },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={item.checked}
                    onClick={() => updatePartial({ [item.key]: !item.checked })}
                    className="w-full min-h-[54px] py-3 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-base font-medium text-ink">{item.label}</span>
                    <span
                      className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        item.checked ? 'bg-accent justify-end' : 'bg-border-strong justify-start'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                ))}
              </div>

              {/* Biometric / Fingerprint Option */}
              <div className="pt-3 border-t border-border-hairline space-y-2.5">
                <div className="flex items-center gap-2 text-base font-semibold text-ink">
                  <Fingerprint className="w-5 h-5 text-accent" aria-hidden="true" />
                  <span>{t.biometricLabel}</span>
                </div>
                {biometricAvailable ? (
                  <button
                    type="button"
                    onClick={handleToggleBiometric}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-accent/40 bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                  >
                    {settings.biometricEnabled ? t.biometricDisable : t.biometricEnable}
                  </button>
                ) : (
                  <p className="text-sm text-ink-muted leading-relaxed">
                    {t.biometricUnsupported}
                  </p>
                )}
                {biometricMsg && (
                  <p role="alert" className="text-sm text-danger">
                    {biometricMsg}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Period Reminder Notification */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-ink flex items-center gap-2.5">
              <Bell className="w-5 h-5" style={{ color: '#B91C1C' }} aria-hidden="true" />
              <span>{t.periodReminderSection}</span>
            </h2>
            <p className="text-base text-ink-secondary leading-relaxed max-w-2xl">
              {notificationStatus === 'granted'
                ? t.periodReminderStatusGranted
                : notificationStatus === 'denied'
                ? t.periodReminderStatusDenied
                : notificationStatus === 'unsupported'
                ? t.periodReminderStatusUnsupported
                : t.periodReminderStatusDefault}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.periodReminderEnabled}
            aria-label={t.periodReminderToggle}
            onClick={() => onTogglePeriodReminder(!settings.periodReminderEnabled)}
            className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 flex items-center mt-1 cursor-pointer ${
              settings.periodReminderEnabled ? 'bg-accent justify-end' : 'bg-border-strong justify-start'
            }`}
          >
            <span className="w-6 h-6 rounded-full bg-white shadow-xs" />
          </button>
        </div>

        <p className="text-base font-medium text-ink">{t.periodReminderToggle}</p>

        <div className="flex flex-wrap gap-3">
          {notificationStatus === 'default' && (
            <button
              type="button"
              onClick={onEnableNotifications}
              className="min-h-[48px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
            >
              {t.periodReminderEnableBrowser}
            </button>
          )}
          <button
            type="button"
            onClick={onSendTestReminder}
            className="min-h-[48px] px-5 rounded-xl border border-border-strong bg-surface-subtle text-ink font-semibold text-base hover:bg-border-hairline transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            <span>{t.periodReminderTestBtn}</span>
          </button>
        </div>

        <p className="text-sm text-ink-muted leading-relaxed max-w-2xl">
          {t.periodReminderOfflineNote}
        </p>
      </section>

      {/* Backup & Restore */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-5">
        <div>
          <h2 className="text-xl font-bold text-ink">{t.backupSection}</h2>
          <p className="mt-1 text-base text-ink-secondary leading-relaxed max-w-2xl">
            {t.backupDesc}
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileSelected}
          className="sr-only"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[54px] px-5 inline-flex items-center justify-center gap-2.5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
          >
            <Download className="w-5 h-5" aria-hidden="true" />
            <span>{t.exportBackup}</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[54px] px-5 inline-flex items-center justify-center gap-2.5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <Upload className="w-5 h-5" aria-hidden="true" />
            <span>{t.importBackup}</span>
          </button>
        </div>

        {restoreError && (
          <p role="alert" className="text-base font-medium text-danger">
            {restoreError}
          </p>
        )}
      </section>

      {/* PIN Setup / Change / Remove Modal */}
      <ModalSheet
        open={!!pinFlow}
        title={pinModalTitle()}
        onClose={() => {
          setPinFlow(null);
          setPinError('');
        }}
        closeLabel={t.close}
      >
        {pinFlow && (pinFlow.mode === 'setup' || pinFlow.mode === 'change') && pinFlow.step === 'choose-length' ? (
          <div className="space-y-4">
            <p className="text-base text-ink-secondary">{t.pinLengthLabel}</p>
            <div className="grid grid-cols-2 gap-3">
              {([4, 6] as const).map((len) => (
                <button
                  key={len}
                  type="button"
                  onClick={() => {
                    setPinError('');
                    setPinFlow({ ...pinFlow, step: 'enter', length: len });
                  }}
                  className="min-h-[68px] rounded-2xl border border-border-strong bg-surface text-xl font-bold text-ink hover:border-accent hover:bg-accent-soft hover:text-accent transition-colors cursor-pointer"
                >
                  {len === 4 ? t.digits4 : t.digits6}
                </button>
              ))}
            </div>
          </div>
        ) : pinFlow ? (
          <PinPad
            lang={lang}
            title={pinModalTitle()}
            length={pinFlow.mode === 'remove' || pinFlow.step === 'verify' ? settings.pinLength : pinFlow.length}
            error={pinError}
            busy={busy}
            resetTrigger={pinResetKey}
            onComplete={handlePinComplete}
            onCancel={() => {
              setPinFlow(null);
              setPinError('');
            }}
          />
        ) : null}
      </ModalSheet>

      {/* Restore Preview Modal */}
      <ModalSheet
        open={!!restoreCandidate}
        title={t.restorePreviewTitle}
        onClose={() => setRestoreCandidate(null)}
        closeLabel={t.close}
      >
        {restoreCandidate && (
          <div className="space-y-5">
            <p className="text-base text-ink-secondary">{t.restorePreviewDesc}</p>
            <p className="text-sm text-ink-muted tabular-nums">
              {formatDateTime(restoreCandidate.exportedAt, lang)}
            </p>
            <ul className="divide-y divide-border-hairline border-y border-border-hairline text-base">
              <li className="py-2.5 flex justify-between">
                <span className="text-ink-secondary">{t.rewardsTitle}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {localizeDigits(restoreCandidate.data.rewardEntries.length, lang)}
                </span>
              </li>
              <li className="py-2.5 flex justify-between">
                <span className="text-ink-secondary">{t.periodTitle}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {localizeDigits(restoreCandidate.data.periodEntries?.length ?? 0, lang)}
                </span>
              </li>
              <li className="py-2.5 flex justify-between">
                <span className="text-ink-secondary">{t.doctorsTitle}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {localizeDigits(restoreCandidate.data.doctors.length, lang)}
                </span>
              </li>
              <li className="py-2.5 flex justify-between">
                <span className="text-ink-secondary">{t.familyTitle}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {localizeDigits(restoreCandidate.data.familyMembers.length, lang)}
                </span>
              </li>
              <li className="py-2.5 flex justify-between">
                <span className="text-ink-secondary">{t.bankTitle}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {localizeDigits(restoreCandidate.data.bankAccounts.length, lang)}
                </span>
              </li>
              <li className="py-2.5 flex justify-between">
                <span className="text-ink-secondary">{t.educationTitle}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {localizeDigits(restoreCandidate.data.educationRecords?.length ?? 0, lang)}
                </span>
              </li>
              <li className="py-2.5 flex justify-between">
                <span className="text-ink-secondary">{t.aimTitle}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {localizeDigits(restoreCandidate.data.aimRecords?.length ?? 0, lang)}
                </span>
              </li>
            </ul>
            <p className="text-sm text-ink-muted">{t.pinNotInBackup}</p>
            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleConfirmRestore('merge')}
                className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
              >
                {t.restoreMerge}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleConfirmRestore('replace')}
                className="min-h-[50px] px-5 rounded-xl border border-danger/40 text-danger font-semibold text-base hover:bg-danger-soft transition-colors cursor-pointer disabled:opacity-60"
              >
                {t.restoreReplace}
              </button>
              <button
                type="button"
                onClick={() => setRestoreCandidate(null)}
                className="min-h-[48px] px-5 rounded-xl text-ink-secondary font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
};
