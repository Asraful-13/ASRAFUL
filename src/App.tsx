import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Clock,
  Landmark,
  Home,
  Lock,
  MessageSquare,
  Pill,
  Settings as SettingsIcon,
  User,
  Users,
} from 'lucide-react';
import type {
  AimRecord,
  AppDataSnapshot,
  AppScreen,
  AppSettings,
  BackupPayload,
  BankAccount,
  Doctor,
  DoctorDocument,
  DoctorMedicine,
  EducationDocument,
  EducationRecord,
  FamilyMember,
  Language,
  LockScope,
  PeriodEntry,
  PeriodFlow,
  PersonalInfo,
  RewardEntry,
} from './types/models';
import {
  createId,
  loadAllData,
  removeBankAccount,
  removeAimRecord,
  removeDoctor,
  removeEducationRecord,
  removeFamilyMember,
  removePeriodEntry,
  removeRewardEntry,
  restoreBackupData,
  savePersonalInfo,
  saveSettings,
  upsertAimRecord,
  upsertBankAccount,
  upsertDoctor,
  upsertEducationRecord,
  upsertFamilyMember,
  upsertPeriodEntry,
} from './db/localDb';
import { addDaysIso, getNextPeriodEstimate } from './utils/periodCycle';
import {
  dismissPeriodBanner,
  getNotificationPermission,
  isPeriodBannerDismissed,
  markPeriodNotificationSent,
  requestNotificationPermission,
  sendDeviceNotification,
  wasPeriodNotificationSent,
  type NotificationStatus,
} from './utils/notifications';
import { authenticateBiometric, verifyPin } from './utils/security';
import {
  formatTime12h,
  getCurrentTimeHHMM,
  markMedicineAlarmTriggered,
  playMedicineAlarmSound,
  wasMedicineAlarmTriggered,
  type AlarmSoundHandle,
} from './utils/medicineAlarm';
import { getStrings } from './i18n/translations';
import {
  formatDate,
  formatSmsHref,
  getMonthName,
  getTodayIso,
  localizeDigits,
} from './utils/format';
import { PinPad } from './components/PinPad';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Toast } from './components/Toast';
import { OfflineBanner } from './components/OfflineBanner';
import { HomeView } from './views/HomeView';
import { PersonalInfoView } from './views/PersonalInfoView';
import { DoctorsView } from './views/DoctorsView';
import { DoctorDetailView } from './views/DoctorDetailView';
import { FamilyView } from './views/FamilyView';
import { BankView } from './views/BankView';
import { SettingsView } from './views/SettingsView';
import { PeriodCycleView } from './views/PeriodCycleView';
import { EducationView } from './views/EducationView';
import { AimView } from './views/AimView';

type PendingDelete =
  | { kind: 'reward'; item: RewardEntry }
  | { kind: 'doctor'; item: Doctor }
  | { kind: 'family'; item: FamilyMember }
  | { kind: 'bank'; item: BankAccount }
  | { kind: 'period'; item: PeriodEntry }
  | { kind: 'doctor-doc'; doctor: Doctor; doc: DoctorDocument }
  | { kind: 'doctor-med'; doctor: Doctor; med: DoctorMedicine }
  | { kind: 'education'; item: EducationRecord }
  | { kind: 'education-doc'; record: EducationRecord; doc: EducationDocument }
  | { kind: 'aim'; item: AimRecord }
  | null;

interface ActiveMedicineAlarm {
  doctor: Doctor;
  med: DoctorMedicine;
  time: string;
}

interface SnoozedMedicineAlarm {
  atMs: number;
  doctorId: string;
  medId: string;
  time: string;
}

export default function App() {
  const [data, setData] = useState<AppDataSnapshot | null>(null);
  const [loadError, setLoadError] = useState('');
  const [screen, setScreen] = useState<AppScreen>({ name: 'home' });
  const [unlockedScopes, setUnlockedScopes] = useState<Set<LockScope>>(new Set());
  const [unlockError, setUnlockError] = useState('');
  const [unlockResetKey, setUnlockResetKey] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus>(() =>
    getNotificationPermission()
  );
  const [periodBannerDismissed, setPeriodBannerDismissed] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState<ActiveMedicineAlarm | null>(null);
  const alarmSoundRef = useRef<AlarmSoundHandle | null>(null);
  const snoozeQueueRef = useRef<SnoozedMedicineAlarm[]>([]);

  // Initial load from IndexedDB
  useEffect(() => {
    let active = true;
    loadAllData()
      .then((snap) => {
        if (!active) return;
        setData(snap);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Could not access local storage on this device.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync language & text size attributes on <html>
  useEffect(() => {
    if (!data) return;
    document.documentElement.setAttribute('lang', data.settings.language);
    document.documentElement.setAttribute('data-lang', data.settings.language);
    document.documentElement.setAttribute('data-text-size', data.settings.textSize);
  }, [data?.settings.language, data?.settings.textSize]);

  const lang: Language = data?.settings.language ?? 'en';
  const t = getStrings(lang);

  const notify = useCallback((msg: string) => setToast(msg), []);

  const todayIso = getTodayIso();
  const nextPeriodEstimate = useMemo(() => {
    if (!data) return null;
    return getNextPeriodEstimate(data.periodEntries, data.settings.cycleLengthDays, todayIso);
  }, [data?.periodEntries, data?.settings.cycleLengthDays, todayIso]);

  const isAppLocked = !!(
    data?.settings.pinEnabled &&
    data.settings.lockAppOnLaunch &&
    !unlockedScopes.has('app')
  );

  useEffect(() => {
    if (!nextPeriodEstimate) {
      setPeriodBannerDismissed(false);
      return;
    }
    setPeriodBannerDismissed(
      isPeriodBannerDismissed(todayIso, nextPeriodEstimate.nextPeriodDate)
    );
  }, [todayIso, nextPeriodEstimate?.nextPeriodDate]);

  useEffect(() => {
    if (!data || isAppLocked || !data.settings.periodReminderEnabled || !nextPeriodEstimate) {
      return;
    }
    const { nextPeriodDate, daysUntilNext } = nextPeriodEstimate;
    if (daysUntilNext !== 1 && daysUntilNext !== 0) return;
    if (notificationStatus !== 'granted') return;
    if (wasPeriodNotificationSent(nextPeriodDate, daysUntilNext)) return;

    const formattedDate = formatDate(nextPeriodDate, lang);
    const body =
      daysUntilNext === 1
        ? t.periodReminderNotificationTomorrow(formattedDate)
        : t.periodReminderNotificationToday(formattedDate);

    sendDeviceNotification(
      t.periodReminderNotificationTitle,
      body,
      `period-reminder-${nextPeriodDate}-${daysUntilNext}`
    ).then((sent) => {
      if (sent) markPeriodNotificationSent(nextPeriodDate, daysUntilNext);
    });
  }, [data, isAppLocked, nextPeriodEstimate, notificationStatus, lang, t]);

  const handleDismissPeriodBanner = useCallback(() => {
    if (nextPeriodEstimate) {
      dismissPeriodBanner(todayIso, nextPeriodEstimate.nextPeriodDate);
    }
    setPeriodBannerDismissed(true);
  }, [todayIso, nextPeriodEstimate]);

  const handleEnableNotifications = useCallback(async () => {
    const status = await requestNotificationPermission();
    setNotificationStatus(status);
    if (status === 'granted') {
      notify(t.periodReminderStatusGranted);
    } else if (status === 'denied') {
      notify(t.periodReminderStatusDenied);
    } else if (status === 'unsupported') {
      notify(t.periodReminderStatusUnsupported);
    }
  }, [notify, t]);

  const handleTogglePeriodReminder = useCallback(
    async (enabled: boolean) => {
      if (!data) return;
      const { id: _id, updatedAt: _u, ...base } = data.settings;
      const saved = await saveSettings({ ...base, periodReminderEnabled: enabled });
      setData((prev) => (prev ? { ...prev, settings: saved } : prev));
      if (enabled && getNotificationPermission() === 'default') {
        const status = await requestNotificationPermission();
        setNotificationStatus(status);
      }
      notify(t.savedNotice);
    },
    [data, notify, t.savedNotice]
  );

  const handleSendTestReminder = useCallback(async () => {
    let status = getNotificationPermission();
    if (status === 'default') {
      status = await requestNotificationPermission();
      setNotificationStatus(status);
    }
    if (status === 'granted') {
      const sent = await sendDeviceNotification(
        t.periodReminderTestTitle,
        t.periodReminderTestBody,
        `period-reminder-test-${Date.now()}`
      );
      if (sent) {
        notify(t.periodReminderTestSent);
        return;
      }
    }
    notify(t.periodReminderTestFallback);
  }, [notify, t]);

  const stopAlarmAudio = useCallback(() => {
    if (alarmSoundRef.current) {
      alarmSoundRef.current.stop();
      alarmSoundRef.current = null;
    }
    try {
      navigator.vibrate?.(0);
    } catch {
      // Ignore vibration errors
    }
  }, []);

  const triggerMedicineAlarm = useCallback(
    (doctor: Doctor, med: DoctorMedicine, time: string, sendPush: boolean) => {
      stopAlarmAudio();
      setActiveAlarm({ doctor, med, time });
      alarmSoundRef.current = playMedicineAlarmSound();
      try {
        navigator.vibrate?.([300, 150, 300, 150, 300]);
      } catch {
        // Ignore vibration errors
      }
      if (sendPush && getNotificationPermission() === 'granted') {
        const displayTime = formatTime12h(time, lang, med.timeDayParts?.[time]);
        const doseMeal = med.timeMealTimings?.[time] ?? med.mealTiming;
        const mealLabel = doseMeal ? t.medicineMealTimings[doseMeal] : '';
        const combinedNote = [mealLabel, med.timingNote].filter(Boolean).join(' · ');
        const body = t.medicineSmsBody(med.name, med.dosage, displayTime, combinedNote);
        sendDeviceNotification(
          t.medicineAlarmModalTitle,
          body,
          `med-alarm-${med.id}-${time}-${Date.now()}`
        ).catch(() => undefined);
      }
    },
    [lang, stopAlarmAudio, t]
  );

  const handleStopActiveAlarm = useCallback(() => {
    stopAlarmAudio();
    setActiveAlarm(null);
  }, [stopAlarmAudio]);

  const handleSnoozeActiveAlarm = useCallback(() => {
    if (activeAlarm) {
      snoozeQueueRef.current.push({
        atMs: Date.now() + 5 * 60 * 1000,
        doctorId: activeAlarm.doctor.id,
        medId: activeAlarm.med.id,
        time: activeAlarm.time,
      });
    }
    stopAlarmAudio();
    setActiveAlarm(null);
    notify(t.medicineAlarmSnoozedNotice);
  }, [activeAlarm, notify, stopAlarmAudio, t.medicineAlarmSnoozedNotice]);

  const handleTestMedicineAlarm = useCallback(
    (doctor: Doctor, med: DoctorMedicine) => {
      const displayTime = med.times[0] ?? getCurrentTimeHHMM();
      triggerMedicineAlarm(doctor, med, displayTime, true);
    },
    [triggerMedicineAlarm]
  );

  // Clean up alarm audio on unmount
  useEffect(() => {
    return () => {
      stopAlarmAudio();
    };
  }, [stopAlarmAudio]);

  // Live Medicine Alarm Scheduler (checks every 15s across all doctors)
  useEffect(() => {
    if (!data || isAppLocked) return;

    const checkAlarms = () => {
      if (activeAlarm) return;
      const now = new Date();
      const nowMs = now.getTime();
      const todayKey = getTodayIso();
      const hhmm = getCurrentTimeHHMM(now);

      // 1) Check snoozed alarms first
      const dueIdx = snoozeQueueRef.current.findIndex((item) => item.atMs <= nowMs);
      if (dueIdx !== -1) {
        const [due] = snoozeQueueRef.current.splice(dueIdx, 1);
        const doctor = data.doctors.find((d) => d.id === due.doctorId);
        const med = doctor?.medicines?.find((m) => m.id === due.medId);
        if (doctor && med) {
          triggerMedicineAlarm(doctor, med, due.time, true);
          return;
        }
      }

      // 2) Check scheduled daily medicine alarms
      for (const doctor of data.doctors) {
        const meds = doctor.medicines ?? [];
        for (const med of meds) {
          if (!med.alarmEnabled) continue;
          if (!med.times.includes(hhmm)) continue;
          if (wasMedicineAlarmTriggered(todayKey, med.id, hhmm)) continue;
          markMedicineAlarmTriggered(todayKey, med.id, hhmm);
          triggerMedicineAlarm(doctor, med, hhmm, true);
          return;
        }
      }
    };

    checkAlarms();
    const timer = window.setInterval(checkAlarms, 15_000);
    return () => window.clearInterval(timer);
  }, [data, isAppLocked, activeAlarm, triggerMedicineAlarm]);

  const navigate = useCallback((next: AppScreen) => {
    setUnlockError('');
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const goBack = useCallback(() => {
    setUnlockError('');
    setScreen((curr) => {
      switch (curr.name) {
        case 'personal':
        case 'education':
        case 'aim':
        case 'family':
        case 'bank':
        case 'settings':
          return { name: 'home' };
        case 'health':
        case 'doctors':
        case 'period-cycle':
          return { name: 'personal' };
        case 'health-month':
        case 'doctor-detail':
          return { name: 'health' };
        default:
          return { name: 'home' };
      }
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const lockNow = useCallback(() => {
    setUnlockedScopes(new Set());
    setUnlockError('');
    setUnlockResetKey((k) => k + 1);
    notify(t.locked);
  }, [notify, t.locked]);

  const updateSettings = useCallback(
    async (next: Omit<AppSettings, 'id' | 'updatedAt'>) => {
      const saved = await saveSettings(next);
      setData((prev) => (prev ? { ...prev, settings: saved } : prev));
      // Keep current session unlocked if PIN was just turned on or changed
      if (saved.pinEnabled) {
        setUnlockedScopes(new Set(['app', 'health', 'bank']));
      }
    },
    []
  );

  const handleLanguageChange = useCallback(
    async (nextLang: Language) => {
      if (!data) return;
      const { id: _id, updatedAt: _u, ...rest } = data.settings;
      const saved = await saveSettings({ ...rest, language: nextLang });
      setData((prev) => (prev ? { ...prev, settings: saved } : prev));
    },
    [data]
  );

  const handleSavePersonal = useCallback(
    async (info: Omit<PersonalInfo, 'id' | 'updatedAt'>) => {
      const saved = await savePersonalInfo(info);
      setData((prev) => (prev ? { ...prev, personalInfo: saved } : prev));
      notify(t.savedNotice);
    },
    [notify, t.savedNotice]
  );

  const handleAddDoctor = useCallback(
    async (
      input: Pick<Doctor, 'name' | 'specialty' | 'hospital' | 'phone' | 'address' | 'notes'>
    ) => {
      const saved = await upsertDoctor({
        id: createId('doctor'),
        ...input,
        appointments: [],
      });
      setData((prev) =>
        prev ? { ...prev, doctors: [...prev.doctors, saved] } : prev
      );
      notify(t.savedNotice);
      return saved;
    },
    [notify, t.savedNotice]
  );

  const handleUpdateDoctor = useCallback(
    async (doctor: Doctor) => {
      const saved = await upsertDoctor(doctor);
      setData((prev) =>
        prev
          ? {
              ...prev,
              doctors: prev.doctors.map((d) => (d.id === saved.id ? saved : d)),
            }
          : prev
      );
      notify(t.savedNotice);
    },
    [notify, t.savedNotice]
  );

  const handleSaveFamilyMember = useCallback(
    async (
      member: Omit<FamilyMember, 'id' | 'createdAt' | 'updatedAt'> & {
        id?: string;
        createdAt?: string;
      }
    ) => {
      const saved = await upsertFamilyMember({
        ...member,
        id: member.id ?? createId('family'),
      });
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.familyMembers.some((m) => m.id === saved.id);
        const list = exists
          ? prev.familyMembers.map((m) => (m.id === saved.id ? saved : m))
          : [...prev.familyMembers, saved];
        list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        return { ...prev, familyMembers: list };
      });
      notify(t.savedNotice);
    },
    [notify, t.savedNotice]
  );

  const handleSaveBankAccount = useCallback(
    async (
      account: Omit<BankAccount, 'id' | 'createdAt' | 'updatedAt'> & {
        id?: string;
        createdAt?: string;
      }
    ) => {
      const saved = await upsertBankAccount({
        ...account,
        id: account.id ?? createId('bank'),
      });
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.bankAccounts.some((b) => b.id === saved.id);
        const list = exists
          ? prev.bankAccounts.map((b) => (b.id === saved.id ? saved : b))
          : [...prev.bankAccounts, saved];
        list.sort((a, b) => (a.bankName || '').localeCompare(b.bankName || ''));
        return { ...prev, bankAccounts: list };
      });
      notify(t.savedNotice);
    },
    [notify, t.savedNotice]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'reward') {
      await removeRewardEntry(pendingDelete.item.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              rewardEntries: prev.rewardEntries.filter((r) => r.id !== pendingDelete.item.id),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'doctor') {
      await removeDoctor(pendingDelete.item.id);
      setData((prev) =>
        prev
          ? { ...prev, doctors: prev.doctors.filter((d) => d.id !== pendingDelete.item.id) }
          : prev
      );
      if (screen.name === 'doctor-detail' && screen.doctorId === pendingDelete.item.id) {
        setScreen({ name: 'doctors' });
      }
    } else if (pendingDelete.kind === 'family') {
      await removeFamilyMember(pendingDelete.item.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              familyMembers: prev.familyMembers.filter((m) => m.id !== pendingDelete.item.id),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'bank') {
      await removeBankAccount(pendingDelete.item.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              bankAccounts: prev.bankAccounts.filter((b) => b.id !== pendingDelete.item.id),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'period') {
      await removePeriodEntry(pendingDelete.item.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              periodEntries: prev.periodEntries.filter((p) => p.id !== pendingDelete.item.id),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'doctor-doc') {
      const nextDocs = (pendingDelete.doctor.documents ?? []).filter(
        (d) => d.id !== pendingDelete.doc.id
      );
      const saved = await upsertDoctor({ ...pendingDelete.doctor, documents: nextDocs });
      setData((prev) =>
        prev
          ? {
              ...prev,
              doctors: prev.doctors.map((d) => (d.id === saved.id ? saved : d)),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'doctor-med') {
      const nextMeds = (pendingDelete.doctor.medicines ?? []).filter(
        (m) => m.id !== pendingDelete.med.id
      );
      const saved = await upsertDoctor({ ...pendingDelete.doctor, medicines: nextMeds });
      setData((prev) =>
        prev
          ? {
              ...prev,
              doctors: prev.doctors.map((d) => (d.id === saved.id ? saved : d)),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'education') {
      await removeEducationRecord(pendingDelete.item.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              educationRecords: prev.educationRecords.filter(
                (ed) => ed.id !== pendingDelete.item.id
              ),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'education-doc') {
      const nextDocs = (pendingDelete.record.documents ?? []).filter(
        (d) => d.id !== pendingDelete.doc.id
      );
      const saved = await upsertEducationRecord({ ...pendingDelete.record, documents: nextDocs });
      setData((prev) =>
        prev
          ? {
              ...prev,
              educationRecords: prev.educationRecords.map((ed) =>
                ed.id === saved.id ? saved : ed
              ),
            }
          : prev
      );
    } else if (pendingDelete.kind === 'aim') {
      await removeAimRecord(pendingDelete.item.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              aimRecords: prev.aimRecords.filter((a) => a.id !== pendingDelete.item.id),
            }
          : prev
      );
    }
    setPendingDelete(null);
    notify(t.deletedNotice);
  }, [pendingDelete, screen, notify, t.deletedNotice]);

  const handleSaveEducationRecord = useCallback(
    async (
      record: Omit<EducationRecord, 'id' | 'createdAt' | 'updatedAt'> & {
        id?: string;
        createdAt?: string;
      }
    ) => {
      const saved = await upsertEducationRecord({
        ...record,
        id: record.id ?? createId('edu'),
      });
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.educationRecords.some((ed) => ed.id === saved.id);
        const list = exists
          ? prev.educationRecords.map((ed) => (ed.id === saved.id ? saved : ed))
          : [saved, ...prev.educationRecords];
        list.sort(
          (a, b) =>
            (b.passingYear || '').localeCompare(a.passingYear || '') ||
            b.updatedAt.localeCompare(a.updatedAt)
        );
        return { ...prev, educationRecords: list };
      });
      notify(t.savedNotice);
    },
    [notify, t.savedNotice]
  );

  const handleSaveAimRecord = useCallback(
    async (
      record: Omit<AimRecord, 'id' | 'createdAt' | 'updatedAt'> & {
        id?: string;
        createdAt?: string;
      }
    ) => {
      const saved = await upsertAimRecord({
        ...record,
        id: record.id ?? createId('aim'),
      });
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.aimRecords.some((a) => a.id === saved.id);
        const list = exists
          ? prev.aimRecords.map((a) => (a.id === saved.id ? saved : a))
          : [saved, ...prev.aimRecords];
        list.sort(
          (a, b) =>
            b.year - a.year ||
            (b.month ?? 0) - (a.month ?? 0) ||
            b.updatedAt.localeCompare(a.updatedAt)
        );
        return { ...prev, aimRecords: list };
      });
      notify(t.savedNotice);
    },
    [notify, t.savedNotice]
  );

  const handleToggleAimStatus = useCallback(async (record: AimRecord) => {
    const nextStatus = record.status === 'done' ? 'not_done' : 'done';
    const saved = await upsertAimRecord({ ...record, status: nextStatus });
    setData((prev) =>
      prev
        ? {
            ...prev,
            aimRecords: prev.aimRecords.map((a) => (a.id === saved.id ? saved : a)),
          }
        : prev
    );
  }, []);

  const handleSavePeriodDate = useCallback(
    async (date: string, flow: PeriodFlow, note: string) => {
      const existing = data?.periodEntries.find((p) => p.date === date);
      const saved = await upsertPeriodEntry({
        id: existing?.id ?? `period_${date}`,
        createdAt: existing?.createdAt,
        date,
        flow,
        note,
      });
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.periodEntries.some((p) => p.date === saved.date);
        const list = exists
          ? prev.periodEntries.map((p) => (p.date === saved.date ? saved : p))
          : [...prev.periodEntries, saved];
        list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        return { ...prev, periodEntries: list };
      });
      notify(t.savedNotice);
    },
    [data?.periodEntries, notify, t.savedNotice]
  );

  const handleSavePeriodRange = useCallback(
    async (startDate: string, days: number, flow: PeriodFlow, note: string) => {
      const savedItems: PeriodEntry[] = [];
      for (let i = 0; i < days; i++) {
        const d = addDaysIso(startDate, i);
        const existing = data?.periodEntries.find((p) => p.date === d);
        const item = await upsertPeriodEntry({
          id: existing?.id ?? `period_${d}`,
          createdAt: existing?.createdAt,
          date: d,
          flow,
          note: i === 0 ? note : existing?.note ?? '',
        });
        savedItems.push(item);
      }
      setData((prev) => {
        if (!prev) return prev;
        const map = new Map(prev.periodEntries.map((p) => [p.date, p]));
        for (const item of savedItems) map.set(item.date, item);
        const list = Array.from(map.values()).sort((a, b) =>
          (b.date || '').localeCompare(a.date || '')
        );
        return { ...prev, periodEntries: list };
      });
      notify(t.rangeSavedNotice(days));
    },
    [data?.periodEntries, notify, t]
  );

  const handleUpdateCycleSettings = useCallback(
    async (cycleLengthDays: number, periodLengthDays: number) => {
      if (!data) return;
      const { id: _id, updatedAt: _u, ...base } = data.settings;
      const saved = await saveSettings({ ...base, cycleLengthDays, periodLengthDays });
      setData((prev) => (prev ? { ...prev, settings: saved } : prev));
      notify(t.savedNotice);
    },
    [data, notify, t.savedNotice]
  );

  const handleRestoreBackup = useCallback(
    async (payload: BackupPayload, mode: 'replace' | 'merge') => {
      const fresh = await restoreBackupData(payload, mode);
      setData(fresh);
    },
    []
  );

  // Loading & error states
  if (loadError) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-canvas text-center">
        <div className="max-w-md p-8 rounded-2xl bg-surface border border-border-hairline space-y-3">
          <h1 className="text-2xl font-bold text-ink">Itika Parvin</h1>
          <p className="text-base text-danger">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas">
        <p className="text-lg font-medium text-ink-secondary">Itika Parvin · ইতিকা পারভিন</p>
      </div>
    );
  }

  // Determine if a lock screen is required
  let requiredScope: LockScope | null = null;
  if (data.settings.pinEnabled) {
    if (data.settings.lockAppOnLaunch && !unlockedScopes.has('app')) {
      requiredScope = 'app';
    } else if (
      (screen.name === 'health' ||
        screen.name === 'health-month' ||
        screen.name === 'doctors' ||
        screen.name === 'doctor-detail' ||
        screen.name === 'period-cycle') &&
      data.settings.lockHealth &&
      !unlockedScopes.has('health')
    ) {
      requiredScope = 'health';
    } else if (
      screen.name === 'bank' &&
      data.settings.lockBank &&
      !unlockedScopes.has('bank')
    ) {
      requiredScope = 'bank';
    }
  }

  const handleUnlockPin = async (pin: string) => {
    if (!requiredScope) return;
    const ok = await verifyPin(pin, data.settings.pinSalt, data.settings.pinHash);
    if (!ok) {
      setUnlockError(t.pinIncorrect);
      setUnlockResetKey((k) => k + 1);
      return;
    }
    setUnlockError('');
    setUnlockedScopes((prev) => {
      const next = new Set(prev);
      next.add(requiredScope!);
      return next;
    });
  };

  const handleUnlockBiometric = async () => {
    if (!requiredScope) return;
    try {
      const ok = await authenticateBiometric(data.settings.biometricCredentialId);
      if (ok) {
        setUnlockError('');
        setUnlockedScopes((prev) => {
          const next = new Set(prev);
          next.add(requiredScope!);
          return next;
        });
      } else {
        setUnlockError(t.biometricFailed);
      }
    } catch {
      setUnlockError(t.biometricFailed);
    }
  };

  // Full-screen App Lock Gate
  if (requiredScope === 'app') {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-canvas">
        <div className="w-full max-w-md p-6 sm:p-8 rounded-3xl bg-surface border border-border-hairline">
          <PinPad
            lang={lang}
            title={t.unlockAppTitle}
            subtitle={t.enterPinToUnlock}
            length={data.settings.pinLength}
            error={unlockError}
            showBiometric={data.settings.biometricEnabled && !!data.settings.biometricCredentialId}
            onBiometric={handleUnlockBiometric}
            onComplete={handleUnlockPin}
            resetTrigger={unlockResetKey}
            footerNote={t.forgotPinResetNote}
          />
        </div>
      </div>
    );
  }

  const activeNavTab = (() => {
    if (screen.name === 'home') return 'home';
    if (
      screen.name === 'personal' ||
      screen.name === 'health' ||
      screen.name === 'health-month' ||
      screen.name === 'period-cycle' ||
      screen.name === 'doctors' ||
      screen.name === 'doctor-detail'
    ) {
      return 'personal';
    }
    if (screen.name === 'family') return 'family';
    if (screen.name === 'bank') return 'bank';
    if (screen.name === 'education') return 'education';
    if (screen.name === 'aim') return 'aim';
    return 'settings';
  })();

  const mobileTitle = (() => {
    switch (screen.name) {
      case 'home':
        return t.appName;
      case 'personal':
        return t.personalTitle;
      case 'health':
        return t.healthTitle;
      case 'period-cycle':
        return t.periodTitle;
      case 'education':
        return t.educationTitle;
      case 'aim':
        return t.aimTitle;
      case 'health-month':
        return `${getMonthName(screen.month, lang)} ${localizeDigits(screen.year, lang)}`;
      case 'doctors':
        return t.doctorsListTitle;
      case 'doctor-detail': {
        const idx = data.doctors.findIndex((d) => d.id === screen.doctorId);
        const doc = data.doctors[idx];
        return doc?.name || t.doctorSlot(doc?.defaultSlotLabel ?? idx + 1);
      }
      case 'family':
        return t.familyTitle;
      case 'bank':
        return t.bankTitle;
      case 'settings':
        return t.settingsTitle;
    }
  })();

  const navItems: Array<{
    key: 'home' | 'personal' | 'family' | 'bank' | 'settings';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    target: AppScreen;
  }> = [
    { key: 'home', label: t.navHome, icon: Home, target: { name: 'home' } },
    { key: 'personal', label: t.navPersonal, icon: User, target: { name: 'personal' } },
    { key: 'family', label: t.navFamily, icon: Users, target: { name: 'family' } },
    { key: 'bank', label: t.navBank, icon: Landmark, target: { name: 'bank' } },
    { key: 'settings', label: t.navSettings, icon: SettingsIcon, target: { name: 'settings' } },
  ];

  const renderMainContent = () => {
    if (requiredScope === 'health' || requiredScope === 'bank') {
      return (
        <div className="max-w-md mx-auto p-6 sm:p-8 rounded-3xl bg-surface border border-border-hairline mt-4">
          <PinPad
            lang={lang}
            title={requiredScope === 'bank' ? t.unlockBankTitle : t.unlockHealthTitle}
            subtitle={t.enterPinToUnlock}
            length={data.settings.pinLength}
            error={unlockError}
            showBiometric={data.settings.biometricEnabled && !!data.settings.biometricCredentialId}
            onBiometric={handleUnlockBiometric}
            onComplete={handleUnlockPin}
            onCancel={goBack}
            resetTrigger={unlockResetKey}
            footerNote={t.forgotPinResetNote}
          />
        </div>
      );
    }

    switch (screen.name) {
      case 'home':
        return (
          <HomeView
            lang={lang}
            personalInfo={data.personalInfo}
            doctorCount={data.doctors.length}
            familyCount={data.familyMembers.length}
            bankCount={data.bankAccounts.length}
            rewardCount={data.rewardEntries.length}
            periodCount={data.periodEntries.length}
            educationCount={data.educationRecords.length}
            aimCount={data.aimRecords.length}
            settings={data.settings}
            nextPeriodEstimate={nextPeriodEstimate}
            periodBannerDismissed={periodBannerDismissed}
            onDismissPeriodBanner={handleDismissPeriodBanner}
            onLanguageChange={handleLanguageChange}
            onNavigate={navigate}
          />
        );
      case 'education':
        return (
          <EducationView
            lang={lang}
            records={data.educationRecords}
            onSaveRecord={handleSaveEducationRecord}
            onDeleteRequest={(item) => setPendingDelete({ kind: 'education', item })}
            onDeleteDocRequest={(record, doc) =>
              setPendingDelete({ kind: 'education-doc', record, doc })
            }
          />
        );
      case 'aim':
        return (
          <AimView
            lang={lang}
            records={data.aimRecords}
            onSaveRecord={handleSaveAimRecord}
            onToggleStatus={handleToggleAimStatus}
            onDeleteRequest={(item) => setPendingDelete({ kind: 'aim', item })}
          />
        );
      case 'personal':
        return (
          <PersonalInfoView
            lang={lang}
            personalInfo={data.personalInfo}
            doctorCount={data.doctors.length}
            rewardCount={data.rewardEntries.length}
            periodCount={data.periodEntries.length}
            settings={data.settings}
            onSavePersonalInfo={handleSavePersonal}
            onNavigate={navigate}
          />
        );
      case 'period-cycle':
        return (
          <PeriodCycleView
            lang={lang}
            entries={data.periodEntries}
            cycleLengthDays={data.settings.cycleLengthDays}
            periodLengthDays={data.settings.periodLengthDays}
            periodReminderEnabled={data.settings.periodReminderEnabled}
            notificationStatus={notificationStatus}
            bannerDismissed={periodBannerDismissed}
            onDismissBanner={handleDismissPeriodBanner}
            onToggleReminder={handleTogglePeriodReminder}
            onEnableNotifications={handleEnableNotifications}
            onSendTestReminder={handleSendTestReminder}
            onSaveDate={handleSavePeriodDate}
            onSaveRange={handleSavePeriodRange}
            onDeleteEntry={(item) => setPendingDelete({ kind: 'period', item })}
            onUpdateCycleSettings={handleUpdateCycleSettings}
          />
        );
      case 'health':
      case 'health-month':
      case 'doctors':
        return (
          <DoctorsView
            lang={lang}
            doctors={data.doctors}
            insideHealth={screen.name !== 'doctors'}
            onOpenDoctor={(doctorId) => navigate({ name: 'doctor-detail', doctorId })}
            onAddDoctor={handleAddDoctor}
          />
        );
      case 'doctor-detail': {
        const idx = data.doctors.findIndex((d) => d.id === screen.doctorId);
        const doc = data.doctors[idx];
        if (!doc) {
          return (
            <DoctorsView
              lang={lang}
              doctors={data.doctors}
              onOpenDoctor={(doctorId) => navigate({ name: 'doctor-detail', doctorId })}
              onAddDoctor={handleAddDoctor}
            />
          );
        }
        return (
          <DoctorDetailView
            lang={lang}
            doctor={doc}
            slotIndex={idx}
            onUpdateDoctor={handleUpdateDoctor}
            onDeleteRequest={(item) => setPendingDelete({ kind: 'doctor', item })}
            onDeleteDocumentRequest={(doctor, docItem) =>
              setPendingDelete({ kind: 'doctor-doc', doctor, doc: docItem })
            }
            onDeleteMedicineRequest={(doctor, med) =>
              setPendingDelete({ kind: 'doctor-med', doctor, med })
            }
            onTestMedicineAlarm={handleTestMedicineAlarm}
          />
        );
      }
      case 'family':
        return (
          <FamilyView
            lang={lang}
            members={data.familyMembers}
            onSaveMember={handleSaveFamilyMember}
            onDeleteRequest={(item) => setPendingDelete({ kind: 'family', item })}
          />
        );
      case 'bank':
        return (
          <BankView
            lang={lang}
            accounts={data.bankAccounts}
            onSaveAccount={handleSaveBankAccount}
            onDeleteRequest={(item) => setPendingDelete({ kind: 'bank', item })}
            onNotify={notify}
          />
        );
      case 'settings':
        return (
          <SettingsView
            lang={lang}
            settings={data.settings}
            userName={data.personalInfo.name || t.appName}
            notificationStatus={notificationStatus}
            onUpdateSettings={updateSettings}
            onTogglePeriodReminder={handleTogglePeriodReminder}
            onEnableNotifications={handleEnableNotifications}
            onSendTestReminder={handleSendTestReminder}
            onRestoreBackup={handleRestoreBackup}
            onNotify={notify}
            onLockNow={lockNow}
          />
        );
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      {/* Desktop Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="hidden md:flex sticky top-0 z-30 h-16 bg-surface/95 backdrop-blur-md border-b border-border-hairline px-6 lg:px-10 items-center justify-between gap-8">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={() => navigate({ name: 'home' })}
          className="text-xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.appName}
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-6" aria-label="Primary">
          {navItems.map((item) => {
            const active = activeNavTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.target)}
                className={`min-h-[44px] text-base font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-accent border-accent font-semibold'
                    : 'text-ink-secondary border-transparent hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="shrink-0">
          {data.settings.pinEnabled ? (
            <button
              type="button"
              onClick={lockNow}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-accent text-accent-ink text-sm font-semibold hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{t.lockNow}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate({ name: 'settings' })}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-accent text-accent-ink text-sm font-semibold hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{t.setPin}</span>
            </button>
          )}
        </div>
      </header>

      {/* Mobile Compact Top App Bar (48px) */}
      <header className="md:hidden sticky top-0 z-30 h-12 bg-surface/95 backdrop-blur-md border-b border-border-hairline px-2 flex items-center justify-between gap-2">
        <div className="w-11 flex items-center justify-start shrink-0">
          {screen.name !== 'home' && (
            <button
              type="button"
              onClick={goBack}
              aria-label={t.back}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <h1 className="text-base font-bold text-ink truncate text-center flex-1">
          {mobileTitle}
        </h1>

        <div className="w-11 flex items-center justify-end shrink-0">
          {data.settings.pinEnabled && (
            <button
              type="button"
              onClick={lockNow}
              aria-label={t.lockNow}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-accent hover:bg-accent-soft cursor-pointer"
            >
              <Lock className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 md:pt-8 md:pb-12">
        {screen.name !== 'home' && (
          <button
            type="button"
            onClick={goBack}
            className="hidden md:inline-flex items-center gap-1.5 mb-5 min-h-[40px] px-2 -ml-2 rounded-lg text-base font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            <span>{t.back}</span>
          </button>
        )}

        {renderMainContent()}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (56px) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-border-hairline pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNavTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.target)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-accent font-semibold' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[11px] leading-none truncate max-w-full px-1">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={!!pendingDelete}
        title={t.deleteConfirmTitle}
        description={t.deleteConfirmDesc}
        confirmLabel={t.yesDelete}
        cancelLabel={t.cancel}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      {/* Ringing Medicine Alarm Modal */}
      {activeAlarm && (() => {
        const displayTime = formatTime12h(
          activeAlarm.time,
          lang,
          activeAlarm.med.timeDayParts?.[activeAlarm.time]
        );
        const doseMeal =
          activeAlarm.med.timeMealTimings?.[activeAlarm.time] ?? activeAlarm.med.mealTiming;
        const mealLabel = doseMeal ? t.medicineMealTimings[doseMeal] : '';
        const combinedNote = [mealLabel, activeAlarm.med.timingNote].filter(Boolean).join(' · ');
        const docLabel = activeAlarm.doctor.name || t.doctorSlot(activeAlarm.doctor.defaultSlotLabel ?? 1);
        const smsPhone = activeAlarm.med.reminderPhone || activeAlarm.doctor.phone || '';
        const smsBody = t.medicineSmsBody(
          activeAlarm.med.name,
          activeAlarm.med.dosage,
          displayTime,
          combinedNote
        );
        return (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="med-alarm-title"
            className="fixed inset-0 z-[70] bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-md rounded-3xl bg-surface border-2 border-accent p-6 sm:p-7 space-y-5 text-center shadow-2xl">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-accent-soft text-accent flex items-center justify-center animate-bounce">
                <BellRing className="w-8 h-8" aria-hidden="true" />
              </div>

              <div className="space-y-1.5">
                <h2 id="med-alarm-title" className="text-2xl font-bold text-ink">
                  {t.medicineAlarmModalTitle}
                </h2>
                <p className="text-base text-ink-secondary">{t.medicineAlarmModalSub}</p>
              </div>

              <div className="p-4 rounded-2xl bg-canvas border border-border-hairline space-y-1.5 text-left">
                <p className="text-xl font-bold text-ink flex items-center gap-2">
                  <Pill className="w-5 h-5 text-done shrink-0" aria-hidden="true" />
                  <span className="break-words">{activeAlarm.med.name}</span>
                </p>
                {(mealLabel || activeAlarm.med.dosage || activeAlarm.med.timingNote) && (
                  <p className="text-base text-ink-secondary">
                    {[activeAlarm.med.dosage, mealLabel, activeAlarm.med.timingNote]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <p className="text-sm font-semibold text-accent flex items-center gap-1.5 tabular-nums pt-0.5">
                  <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{displayTime} · {docLabel}</span>
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleStopActiveAlarm}
                  className="w-full min-h-[54px] px-5 rounded-2xl bg-done text-white font-bold text-lg hover:bg-done/90 transition-colors cursor-pointer"
                >
                  {t.medicineAlarmStopBtn}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleSnoozeActiveAlarm}
                    className="min-h-[48px] px-3 rounded-xl bg-surface border border-border-strong text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
                  >
                    {t.medicineAlarmSnoozeBtn}
                  </button>
                  <a
                    href={formatSmsHref(smsPhone, smsBody)}
                    className="min-h-[48px] px-3 rounded-xl bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    <span>{t.medicineSmsReminderBtn}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Non-blocking feedback & offline indicator */}
      <Toast message={toast} onDismiss={() => setToast(null)} />
      <OfflineBanner lang={lang} />
    </div>
  );
}
