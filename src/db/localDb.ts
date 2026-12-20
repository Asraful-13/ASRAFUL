import type {
  AimPeriodType,
  AimRecord,
  AppDataSnapshot,
  AppSettings,
  BackupPayload,
  BankAccount,
  BankAccountType,
  BloodGroup,
  Doctor,
  DoctorDocument,
  DoctorMedicine,
  EducationDocType,
  EducationDocument,
  EducationLevel,
  EducationRecord,
  FamilyMember,
  Language,
  MedicalDocType,
  MedicineDayPart,
  MedicineMealTiming,
  PeriodEntry,
  PeriodFlow,
  PersonalInfo,
  RewardEntry,
  TextSize,
} from '../types/models';

const DB_NAME = 'itika-parvin-db';
const DB_VERSION = 4;

const STORES = {
  personalInfo: 'personalInfo',
  rewardEntries: 'rewardEntries',
  doctors: 'doctors',
  familyMembers: 'familyMembers',
  bankAccounts: 'bankAccounts',
  periodEntries: 'periodEntries',
  educationRecords: 'educationRecords',
  aimRecords: 'aimRecords',
  appSettings: 'appSettings',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

function nowIso(): string {
  return new Date().toISOString();
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createDefaultPersonalInfo(): PersonalInfo {
  return {
    id: 'primary',
    name: 'Itika Parvin',
    dateOfBirth: '',
    phone: '',
    address: '',
    bloodGroup: '',
    photoDataUrl: '',
    updatedAt: nowIso(),
  };
}

export function createDefaultSettings(): AppSettings {
  return {
    id: 'primary',
    language: 'en',
    textSize: 'normal',
    pinEnabled: false,
    pinSalt: '',
    pinHash: '',
    pinLength: 4,
    biometricEnabled: false,
    biometricCredentialId: '',
    lockAppOnLaunch: false,
    lockHealth: true,
    lockBank: true,
    cycleLengthDays: 28,
    periodLengthDays: 5,
    periodReminderEnabled: true,
    updatedAt: nowIso(),
  };
}

function createStarterDoctors(): Doctor[] {
  const ts = nowIso();
  return [1, 2, 3].map((slot) => ({
    id: `doctor_slot_${slot}`,
    defaultSlotLabel: slot,
    name: '',
    specialty: '',
    hospital: '',
    phone: '',
    address: '',
    appointments: [],
    documents: [],
    notes: '',
    createdAt: ts,
    updatedAt: ts,
  }));
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORES.personalInfo)) {
        db.createObjectStore(STORES.personalInfo, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.appSettings)) {
        db.createObjectStore(STORES.appSettings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.rewardEntries)) {
        const rewardStore = db.createObjectStore(STORES.rewardEntries, { keyPath: 'id' });
        rewardStore.createIndex('by_year_month', ['year', 'month'], { unique: false });
        rewardStore.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.doctors)) {
        const doctorStore = db.createObjectStore(STORES.doctors, { keyPath: 'id' });
        doctorStore.createIndex('by_name', 'name', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.familyMembers)) {
        const familyStore = db.createObjectStore(STORES.familyMembers, { keyPath: 'id' });
        familyStore.createIndex('by_name', 'name', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.bankAccounts)) {
        const bankStore = db.createObjectStore(STORES.bankAccounts, { keyPath: 'id' });
        bankStore.createIndex('by_bankName', 'bankName', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.periodEntries)) {
        const periodStore = db.createObjectStore(STORES.periodEntries, { keyPath: 'id' });
        periodStore.createIndex('by_date', 'date', { unique: true });
      }
      if (!db.objectStoreNames.contains(STORES.educationRecords)) {
        const eduStore = db.createObjectStore(STORES.educationRecords, { keyPath: 'id' });
        eduStore.createIndex('by_passingYear', 'passingYear', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.aimRecords)) {
        const aimStore = db.createObjectStore(STORES.aimRecords, { keyPath: 'id' });
        aimStore.createIndex('by_type_year', ['type', 'year'], { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Could not open local database.'));
    };
  });
  return dbPromise;
}

function getAllFromStore<T>(db: IDBDatabase, storeName: StoreName): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function getByKey<T>(db: IDBDatabase, storeName: StoreName, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function putInStore<T>(db: IDBDatabase, storeName: StoreName, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(storeName).put(value);
  });
}

function deleteFromStore(db: IDBDatabase, storeName: StoreName, key: IDBValidKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(storeName).delete(key);
  });
}

export async function loadAllData(): Promise<AppDataSnapshot> {
  const db = await openDatabase();

  let [
    personalInfo,
    settings,
    rewardEntries,
    doctors,
    familyMembers,
    bankAccounts,
    periodEntries,
    educationRecords,
    aimRecords,
  ] = await Promise.all([
    getByKey<PersonalInfo>(db, STORES.personalInfo, 'primary'),
    getByKey<AppSettings>(db, STORES.appSettings, 'primary'),
    getAllFromStore<RewardEntry>(db, STORES.rewardEntries),
    getAllFromStore<Doctor>(db, STORES.doctors),
    getAllFromStore<FamilyMember>(db, STORES.familyMembers),
    getAllFromStore<BankAccount>(db, STORES.bankAccounts),
    getAllFromStore<PeriodEntry>(db, STORES.periodEntries),
    getAllFromStore<EducationRecord>(db, STORES.educationRecords),
    getAllFromStore<AimRecord>(db, STORES.aimRecords),
  ]);

  // Seed initial defaults once on first launch
  const initFlagKey = 'itika-parvin-seeded-v1';
  const alreadySeeded = localStorage.getItem(initFlagKey) === '1';

  if (!personalInfo) {
    personalInfo = createDefaultPersonalInfo();
    await putInStore(db, STORES.personalInfo, personalInfo);
  }
  if (!settings) {
    settings = createDefaultSettings();
    await putInStore(db, STORES.appSettings, settings);
  } else {
    // Normalize older v1 settings missing cycle defaults
    const normalizedSettings: AppSettings = {
      ...settings,
      cycleLengthDays:
        typeof settings.cycleLengthDays === 'number' && settings.cycleLengthDays >= 21 && settings.cycleLengthDays <= 45
          ? settings.cycleLengthDays
          : 28,
      periodLengthDays:
        typeof settings.periodLengthDays === 'number' && settings.periodLengthDays >= 2 && settings.periodLengthDays <= 10
          ? settings.periodLengthDays
          : 5,
      periodReminderEnabled:
        typeof settings.periodReminderEnabled === 'boolean' ? settings.periodReminderEnabled : true,
    };
    if (
      normalizedSettings.cycleLengthDays !== settings.cycleLengthDays ||
      normalizedSettings.periodLengthDays !== settings.periodLengthDays ||
      normalizedSettings.periodReminderEnabled !== settings.periodReminderEnabled
    ) {
      settings = normalizedSettings;
      await putInStore(db, STORES.appSettings, settings);
    }
  }
  if (!alreadySeeded && doctors.length === 0) {
    const starters = createStarterDoctors();
    for (const doc of starters) {
      await putInStore(db, STORES.doctors, doc);
    }
    doctors = starters;
  }
  if (!alreadySeeded) {
    localStorage.setItem(initFlagKey, '1');
  }

  rewardEntries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt.localeCompare(a.updatedAt));
  doctors.sort((a, b) => {
    const sa = a.defaultSlotLabel ?? 999;
    const sb = b.defaultSlotLabel ?? 999;
    if (sa !== sb) return sa - sb;
    return a.createdAt.localeCompare(b.createdAt);
  });
  familyMembers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  bankAccounts.sort((a, b) => (a.bankName || '').localeCompare(b.bankName || ''));
  periodEntries.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  educationRecords.sort((a, b) => (b.passingYear || '').localeCompare(a.passingYear || '') || b.updatedAt.localeCompare(a.updatedAt));
  aimRecords.sort((a, b) => b.year - a.year || (b.month ?? 0) - (a.month ?? 0) || b.updatedAt.localeCompare(a.updatedAt));

  return {
    personalInfo,
    rewardEntries,
    doctors,
    familyMembers,
    bankAccounts,
    periodEntries,
    educationRecords,
    aimRecords,
    settings,
  };
}

export async function savePersonalInfo(info: Omit<PersonalInfo, 'id' | 'updatedAt'>): Promise<PersonalInfo> {
  const db = await openDatabase();
  const next: PersonalInfo = {
    ...info,
    id: 'primary',
    updatedAt: nowIso(),
  };
  await putInStore(db, STORES.personalInfo, next);
  return next;
}

export async function saveSettings(settings: Omit<AppSettings, 'id' | 'updatedAt'>): Promise<AppSettings> {
  const db = await openDatabase();
  const next: AppSettings = {
    ...settings,
    id: 'primary',
    updatedAt: nowIso(),
  };
  await putInStore(db, STORES.appSettings, next);
  return next;
}

export async function upsertRewardEntry(entry: Omit<RewardEntry, 'createdAt' | 'updatedAt'> & { createdAt?: string }): Promise<RewardEntry> {
  const db = await openDatabase();
  const ts = nowIso();
  const next: RewardEntry = {
    ...entry,
    createdAt: entry.createdAt ?? ts,
    updatedAt: ts,
  };
  await putInStore(db, STORES.rewardEntries, next);
  return next;
}

export async function removeRewardEntry(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORES.rewardEntries, id);
}

export async function upsertDoctor(doctor: Omit<Doctor, 'createdAt' | 'updatedAt'> & { createdAt?: string }): Promise<Doctor> {
  const db = await openDatabase();
  const ts = nowIso();
  const next: Doctor = {
    ...doctor,
    createdAt: doctor.createdAt ?? ts,
    updatedAt: ts,
  };
  await putInStore(db, STORES.doctors, next);
  return next;
}

export async function removeDoctor(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORES.doctors, id);
}

export async function upsertFamilyMember(member: Omit<FamilyMember, 'createdAt' | 'updatedAt'> & { createdAt?: string }): Promise<FamilyMember> {
  const db = await openDatabase();
  const ts = nowIso();
  const next: FamilyMember = {
    ...member,
    createdAt: member.createdAt ?? ts,
    updatedAt: ts,
  };
  await putInStore(db, STORES.familyMembers, next);
  return next;
}

export async function removeFamilyMember(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORES.familyMembers, id);
}

export async function upsertBankAccount(account: Omit<BankAccount, 'createdAt' | 'updatedAt'> & { createdAt?: string }): Promise<BankAccount> {
  const db = await openDatabase();
  const ts = nowIso();
  const next: BankAccount = {
    ...account,
    createdAt: account.createdAt ?? ts,
    updatedAt: ts,
  };
  await putInStore(db, STORES.bankAccounts, next);
  return next;
}

export async function removeBankAccount(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORES.bankAccounts, id);
}

export async function upsertPeriodEntry(
  entry: Omit<PeriodEntry, 'createdAt' | 'updatedAt'> & { createdAt?: string }
): Promise<PeriodEntry> {
  const db = await openDatabase();
  const ts = nowIso();
  const id = entry.id || `period_${entry.date}`;
  const next: PeriodEntry = {
    ...entry,
    id,
    createdAt: entry.createdAt ?? ts,
    updatedAt: ts,
  };
  await putInStore(db, STORES.periodEntries, next);
  return next;
}

export async function removePeriodEntry(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORES.periodEntries, id);
}

export async function upsertEducationRecord(
  record: Omit<EducationRecord, 'createdAt' | 'updatedAt'> & { createdAt?: string }
): Promise<EducationRecord> {
  const db = await openDatabase();
  const ts = nowIso();
  const next: EducationRecord = {
    ...record,
    createdAt: record.createdAt ?? ts,
    updatedAt: ts,
  };
  await putInStore(db, STORES.educationRecords, next);
  return next;
}

export async function removeEducationRecord(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORES.educationRecords, id);
}

export async function upsertAimRecord(
  record: Omit<AimRecord, 'createdAt' | 'updatedAt'> & { createdAt?: string }
): Promise<AimRecord> {
  const db = await openDatabase();
  const ts = nowIso();
  const next: AimRecord = {
    ...record,
    createdAt: record.createdAt ?? ts,
    updatedAt: ts,
  };
  await putInStore(db, STORES.aimRecords, next);
  return next;
}

export async function removeAimRecord(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORES.aimRecords, id);
}

export async function buildBackupPayload(): Promise<BackupPayload> {
  const snap = await loadAllData();
  return {
    app: 'itika-parvin',
    schemaVersion: 1,
    exportedAt: nowIso(),
    data: {
      personalInfo: snap.personalInfo,
      rewardEntries: snap.rewardEntries,
      doctors: snap.doctors,
      familyMembers: snap.familyMembers,
      bankAccounts: snap.bankAccounts,
      periodEntries: snap.periodEntries,
      educationRecords: snap.educationRecords,
      aimRecords: snap.aimRecords,
      preferences: {
        language: snap.settings.language,
        textSize: snap.settings.textSize,
        cycleLengthDays: snap.settings.cycleLengthDays,
        periodLengthDays: snap.settings.periodLengthDays,
        periodReminderEnabled: snap.settings.periodReminderEnabled,
      },
    },
  };
}

const VALID_BLOOD: BloodGroup[] = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const VALID_BANK_TYPES: BankAccountType[] = ['savings', 'current', 'fixed_deposit', 'dps', 'other'];
const VALID_FLOWS: PeriodFlow[] = ['light', 'medium', 'heavy'];
const VALID_EDU_LEVELS: EducationLevel[] = [
  'primary',
  'ssc',
  'hsc',
  'diploma',
  'bachelor',
  'master',
  'bed',
  'nursing',
  'computer',
  'vocational',
  'phd',
  'training',
  'other',
];
const VALID_EDU_DOC_TYPES: EducationDocType[] = ['certificate', 'marksheet', 'admit_id', 'other'];

function safeStr(v: unknown, maxLen = 5000): string {
  return typeof v === 'string' ? v.slice(0, maxLen) : '';
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('INVALID_FILE');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'itika-parvin' || !obj.data || typeof obj.data !== 'object') {
    throw new Error('INVALID_FORMAT');
  }
  const data = obj.data as Record<string, unknown>;

  const rawPersonal = (data.personalInfo ?? {}) as Record<string, unknown>;
  const bg = safeStr(rawPersonal.bloodGroup, 10) as BloodGroup;
  const personalInfo: PersonalInfo = {
    id: 'primary',
    name: safeStr(rawPersonal.name, 160) || 'Itika Parvin',
    dateOfBirth: safeStr(rawPersonal.dateOfBirth, 20),
    phone: safeStr(rawPersonal.phone, 40),
    address: safeStr(rawPersonal.address, 500),
    bloodGroup: VALID_BLOOD.includes(bg) ? bg : '',
    photoDataUrl: safeStr(rawPersonal.photoDataUrl, 900_000).startsWith('data:image/')
      ? safeStr(rawPersonal.photoDataUrl, 900_000)
      : '',
    updatedAt: safeStr(rawPersonal.updatedAt, 40) || nowIso(),
  };

  const rawRewards = Array.isArray(data.rewardEntries) ? data.rewardEntries : [];
  const rewardEntries: RewardEntry[] = rawRewards
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((r) => {
      const month = Number(r.month);
      const year = Number(r.year);
      return {
        id: safeStr(r.id, 100) || createId('reward'),
        year: Number.isInteger(year) && year >= 1900 && year <= 2200 ? year : new Date().getFullYear(),
        month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : 1,
        title: safeStr(r.title, 200),
        date: safeStr(r.date, 20),
        note: safeStr(r.note, 2000),
        status: r.status === 'done' ? 'done' : 'not_done',
        createdAt: safeStr(r.createdAt, 40) || nowIso(),
        updatedAt: safeStr(r.updatedAt, 40) || nowIso(),
      };
    });

  const rawDoctors = Array.isArray(data.doctors) ? data.doctors : [];
  const doctors: Doctor[] = rawDoctors
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((d) => ({
      id: safeStr(d.id, 100) || createId('doctor'),
      defaultSlotLabel: typeof d.defaultSlotLabel === 'number' ? d.defaultSlotLabel : undefined,
      name: safeStr(d.name, 160),
      specialty: safeStr(d.specialty, 160),
      hospital: safeStr(d.hospital, 240),
      phone: safeStr(d.phone, 40),
      address: safeStr(d.address, 500),
      appointments: Array.isArray(d.appointments)
        ? d.appointments
            .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
            .map((a) => ({
              id: safeStr(a.id, 100) || createId('appt'),
              date: safeStr(a.date, 20),
              note: safeStr(a.note, 500),
            }))
        : [],
      documents: Array.isArray(d.documents)
        ? d.documents
            .filter((doc): doc is Record<string, unknown> => !!doc && typeof doc === 'object')
            .map((doc): DoctorDocument => {
              const docType: MedicalDocType =
                doc.type === 'blood_report' ? 'blood_report' : 'prescription';
              const rawUrl = safeStr(doc.dataUrl, 12_000_000);
              const safeUrl =
                rawUrl.startsWith('data:image/') || rawUrl.startsWith('data:application/pdf')
                  ? rawUrl
                  : '';
              return {
                id: safeStr(doc.id, 100) || createId('doc'),
                type: docType,
                title: safeStr(doc.title, 200),
                date: safeStr(doc.date, 20),
                fileName: safeStr(doc.fileName, 200),
                mimeType: safeStr(doc.mimeType, 100),
                dataUrl: safeUrl,
                note: safeStr(doc.note, 2000),
                createdAt: safeStr(doc.createdAt, 40) || nowIso(),
              };
            })
            .filter((doc) => !!doc.dataUrl)
        : [],
      medicines: Array.isArray(d.medicines)
        ? d.medicines
            .filter((med): med is Record<string, unknown> => !!med && typeof med === 'object')
            .map((med): DoctorMedicine => {
              const rawUrl = safeStr(med.dataUrl, 12_000_000);
              const safeUrl =
                rawUrl && (rawUrl.startsWith('data:image/') || rawUrl.startsWith('data:application/pdf'))
                  ? rawUrl
                  : '';
              const rawTimes = Array.isArray(med.times) ? med.times : [];
              const times = Array.from(
                new Set(
                  rawTimes
                    .map((t) => safeStr(t, 10))
                    .filter((t) => /^\d{2}:\d{2}$/.test(t))
                )
              ).sort();
              const validMealTimings: MedicineMealTiming[] = [
                'before_meal',
                'after_meal',
                'with_meal',
                'empty_stomach',
              ];
              const rawMeal = safeStr(med.mealTiming, 30) as MedicineMealTiming;
              const mealTiming: MedicineMealTiming = validMealTimings.includes(rawMeal)
                ? rawMeal
                : '';
              const validDayParts: MedicineDayPart[] = [
                'morning',
                'noon',
                'afternoon',
                'evening',
                'night',
              ];
              const timeDayParts: Record<string, MedicineDayPart> = {};
              if (med.timeDayParts && typeof med.timeDayParts === 'object') {
                for (const [k, v] of Object.entries(med.timeDayParts as Record<string, unknown>)) {
                  const key = safeStr(k, 10);
                  const val = safeStr(v, 20) as MedicineDayPart;
                  if (/^\d{2}:\d{2}$/.test(key) && validDayParts.includes(val)) {
                    timeDayParts[key] = val;
                  }
                }
              }
              const timeMealTimings: Record<string, MedicineMealTiming> = {};
              if (med.timeMealTimings && typeof med.timeMealTimings === 'object') {
                for (const [k, v] of Object.entries(
                  med.timeMealTimings as Record<string, unknown>
                )) {
                  const key = safeStr(k, 10);
                  const val = safeStr(v, 30) as MedicineMealTiming;
                  if (/^\d{2}:\d{2}$/.test(key) && validMealTimings.includes(val)) {
                    timeMealTimings[key] = val;
                  }
                }
              }
              return {
                id: safeStr(med.id, 100) || createId('med'),
                name: safeStr(med.name, 200),
                dosage: safeStr(med.dosage, 120),
                mealTiming: mealTiming || undefined,
                timingNote: safeStr(med.timingNote, 300),
                times,
                timeDayParts: Object.keys(timeDayParts).length > 0 ? timeDayParts : undefined,
                timeMealTimings:
                  Object.keys(timeMealTimings).length > 0 ? timeMealTimings : undefined,
                alarmEnabled: Boolean(med.alarmEnabled),
                reminderPhone: safeStr(med.reminderPhone, 20) || undefined,
                fileName: safeUrl ? safeStr(med.fileName, 200) || undefined : undefined,
                mimeType: safeUrl ? safeStr(med.mimeType, 100) || undefined : undefined,
                dataUrl: safeUrl || undefined,
                createdAt: safeStr(med.createdAt, 40) || nowIso(),
              };
            })
            .filter((med) => !!med.name || !!med.dataUrl)
        : [],
      notes: safeStr(d.notes, 2000),
      createdAt: safeStr(d.createdAt, 40) || nowIso(),
      updatedAt: safeStr(d.updatedAt, 40) || nowIso(),
    }));

  const rawFamily = Array.isArray(data.familyMembers) ? data.familyMembers : [];
  const familyMembers: FamilyMember[] = rawFamily
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((m) => {
      const mbg = safeStr(m.bloodGroup, 10) as BloodGroup;
      return {
        id: safeStr(m.id, 100) || createId('family'),
        name: safeStr(m.name, 160),
        relation: safeStr(m.relation, 100),
        dateOfBirth: safeStr(m.dateOfBirth, 20),
        phone: safeStr(m.phone, 40),
        altPhone: safeStr(m.altPhone, 40),
        email: safeStr(m.email, 160),
        bloodGroup: VALID_BLOOD.includes(mbg) ? mbg : '',
        notes: safeStr(m.notes, 2000),
        createdAt: safeStr(m.createdAt, 40) || nowIso(),
        updatedAt: safeStr(m.updatedAt, 40) || nowIso(),
      };
    });

  const rawBank = Array.isArray(data.bankAccounts) ? data.bankAccounts : [];
  const bankAccounts: BankAccount[] = rawBank
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((b) => {
      const t = safeStr(b.accountType, 30) as BankAccountType;
      return {
        id: safeStr(b.id, 100) || createId('bank'),
        bankName: safeStr(b.bankName, 160),
        branch: safeStr(b.branch, 160),
        accountHolderName: safeStr(b.accountHolderName, 160),
        accountNumber: safeStr(b.accountNumber, 80),
        accountType: VALID_BANK_TYPES.includes(t) ? t : 'savings',
        notes: safeStr(b.notes, 2000),
        createdAt: safeStr(b.createdAt, 40) || nowIso(),
        updatedAt: safeStr(b.updatedAt, 40) || nowIso(),
      };
    });

  const rawPeriod = Array.isArray(data.periodEntries) ? data.periodEntries : [];
  const periodEntries: PeriodEntry[] = rawPeriod
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((p) => {
      const dateStr = safeStr(p.date, 20);
      const flow = safeStr(p.flow, 20) as PeriodFlow;
      return {
        id: safeStr(p.id, 100) || (dateStr ? `period_${dateStr}` : createId('period')),
        date: dateStr,
        flow: VALID_FLOWS.includes(flow) ? flow : 'medium',
        note: safeStr(p.note, 2000),
        createdAt: safeStr(p.createdAt, 40) || nowIso(),
        updatedAt: safeStr(p.updatedAt, 40) || nowIso(),
      };
    })
    .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.date));

  const rawEdu = Array.isArray(data.educationRecords) ? data.educationRecords : [];
  const educationRecords: EducationRecord[] = rawEdu
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((ed) => {
      const lvl = safeStr(ed.level, 30) as EducationLevel;
      const docs: EducationDocument[] = Array.isArray(ed.documents)
        ? ed.documents
            .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
            .map((d) => {
              const dt = safeStr(d.type, 30) as EducationDocType;
              const rawUrl = safeStr(d.dataUrl, 12_000_000);
              const safeUrl =
                rawUrl.startsWith('data:image/') || rawUrl.startsWith('data:application/pdf')
                  ? rawUrl
                  : '';
              return {
                id: safeStr(d.id, 100) || createId('edudoc'),
                type: VALID_EDU_DOC_TYPES.includes(dt) ? dt : 'certificate',
                title: safeStr(d.title, 200),
                fileName: safeStr(d.fileName, 200),
                mimeType: safeStr(d.mimeType, 100),
                dataUrl: safeUrl,
                createdAt: safeStr(d.createdAt, 40) || nowIso(),
              };
            })
            .filter((d) => !!d.dataUrl)
        : [];

      return {
        id: safeStr(ed.id, 100) || createId('edu'),
        level: VALID_EDU_LEVELS.includes(lvl) ? lvl : 'other',
        degreeTitle: safeStr(ed.degreeTitle, 200),
        institution: safeStr(ed.institution, 240),
        board: safeStr(ed.board, 200),
        subject: safeStr(ed.subject, 200),
        passingYear: safeStr(ed.passingYear, 12),
        result: safeStr(ed.result, 80),
        rollNumber: safeStr(ed.rollNumber, 80),
        registrationNumber: safeStr(ed.registrationNumber, 80),
        notes: safeStr(ed.notes, 2000),
        documents: docs,
        createdAt: safeStr(ed.createdAt, 40) || nowIso(),
        updatedAt: safeStr(ed.updatedAt, 40) || nowIso(),
      };
    });

  const rawAims = Array.isArray(data.aimRecords) ? data.aimRecords : [];
  const aimRecords: AimRecord[] = rawAims
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((a) => {
      const type: AimPeriodType = a.type === 'yearly' ? 'yearly' : 'monthly';
      const yearNum = Number(a.year);
      const monthNum = Number(a.month);
      return {
        id: safeStr(a.id, 100) || createId('aim'),
        type,
        year: Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= 2200 ? yearNum : new Date().getFullYear(),
        month:
          type === 'monthly' && Number.isInteger(monthNum) && monthNum >= 1 && monthNum <= 12
            ? monthNum
            : type === 'monthly'
            ? new Date().getMonth() + 1
            : undefined,
        title: safeStr(a.title, 200),
        note: safeStr(a.note, 2000),
        status: a.status === 'done' ? 'done' : 'not_done',
        createdAt: safeStr(a.createdAt, 40) || nowIso(),
        updatedAt: safeStr(a.updatedAt, 40) || nowIso(),
      };
    });

  const rawPref = (data.preferences ?? {}) as Record<string, unknown>;
  const lang: Language = rawPref.language === 'bn' ? 'bn' : 'en';
  const textSize: TextSize = rawPref.textSize === 'large' ? 'large' : 'normal';
  const cycleLen = Number(rawPref.cycleLengthDays);
  const periodLen = Number(rawPref.periodLengthDays);

  return {
    app: 'itika-parvin',
    schemaVersion: 1,
    exportedAt: safeStr(obj.exportedAt, 40) || nowIso(),
    data: {
      personalInfo,
      rewardEntries,
      doctors,
      familyMembers,
      bankAccounts,
      periodEntries,
      educationRecords,
      aimRecords,
      preferences: {
        language: lang,
        textSize,
        cycleLengthDays: Number.isInteger(cycleLen) && cycleLen >= 21 && cycleLen <= 45 ? cycleLen : 28,
        periodLengthDays: Number.isInteger(periodLen) && periodLen >= 2 && periodLen <= 10 ? periodLen : 5,
        periodReminderEnabled:
          typeof rawPref.periodReminderEnabled === 'boolean' ? rawPref.periodReminderEnabled : true,
      },
    },
  };
}

export async function restoreBackupData(
  payload: BackupPayload,
  mode: 'replace' | 'merge'
): Promise<AppDataSnapshot> {
  const db = await openDatabase();
  const storeNames: StoreName[] = [
    STORES.personalInfo,
    STORES.rewardEntries,
    STORES.doctors,
    STORES.familyMembers,
    STORES.bankAccounts,
    STORES.periodEntries,
    STORES.educationRecords,
    STORES.aimRecords,
  ];

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);

    if (mode === 'replace') {
      tx.objectStore(STORES.rewardEntries).clear();
      tx.objectStore(STORES.doctors).clear();
      tx.objectStore(STORES.familyMembers).clear();
      tx.objectStore(STORES.bankAccounts).clear();
      tx.objectStore(STORES.periodEntries).clear();
      tx.objectStore(STORES.educationRecords).clear();
      tx.objectStore(STORES.aimRecords).clear();
    }

    tx.objectStore(STORES.personalInfo).put(payload.data.personalInfo);

    for (const r of payload.data.rewardEntries) {
      tx.objectStore(STORES.rewardEntries).put(r);
    }
    for (const d of payload.data.doctors) {
      tx.objectStore(STORES.doctors).put(d);
    }
    for (const f of payload.data.familyMembers) {
      tx.objectStore(STORES.familyMembers).put(f);
    }
    for (const b of payload.data.bankAccounts) {
      tx.objectStore(STORES.bankAccounts).put(b);
    }
    for (const p of payload.data.periodEntries ?? []) {
      tx.objectStore(STORES.periodEntries).put(p);
    }
    for (const ed of payload.data.educationRecords ?? []) {
      tx.objectStore(STORES.educationRecords).put(ed);
    }
    for (const a of payload.data.aimRecords ?? []) {
      tx.objectStore(STORES.aimRecords).put(a);
    }
  });

  if (payload.data.preferences && mode === 'replace') {
    const existingSettings = await getByKey<AppSettings>(db, STORES.appSettings, 'primary');
    const base = existingSettings ?? createDefaultSettings();
    await putInStore(db, STORES.appSettings, {
      ...base,
      language: payload.data.preferences.language,
      textSize: payload.data.preferences.textSize,
      cycleLengthDays: payload.data.preferences.cycleLengthDays ?? base.cycleLengthDays,
      periodLengthDays: payload.data.preferences.periodLengthDays ?? base.periodLengthDays,
      periodReminderEnabled:
        payload.data.preferences.periodReminderEnabled ?? base.periodReminderEnabled ?? true,
      updatedAt: nowIso(),
    });
  }

  localStorage.setItem('itika-parvin-seeded-v1', '1');
  return loadAllData();
}
