export type Language = 'en' | 'bn';
export type TextSize = 'normal' | 'large';
export type BloodGroup = '' | 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type RewardStatus = 'done' | 'not_done';
export type BankAccountType = 'savings' | 'current' | 'fixed_deposit' | 'dps' | 'other';
export type PeriodFlow = 'light' | 'medium' | 'heavy';
export type EducationLevel =
  | 'primary'
  | 'ssc'
  | 'hsc'
  | 'diploma'
  | 'bachelor'
  | 'master'
  | 'bed'
  | 'nursing'
  | 'computer'
  | 'vocational'
  | 'phd'
  | 'training'
  | 'other';
export type EducationDocType = 'certificate' | 'marksheet' | 'admit_id' | 'other';
export type AimPeriodType = 'monthly' | 'yearly';
export type AimStatus = 'done' | 'not_done';

export interface AimRecord {
  id: string;
  type: AimPeriodType;
  year: number;
  month?: number; // 1 to 12 when type === 'monthly'
  title: string;
  note: string;
  status: AimStatus;
  createdAt: string;
  updatedAt: string;
}

export interface EducationDocument {
  id: string;
  type: EducationDocType;
  title: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  createdAt: string;
}

export interface EducationRecord {
  id: string;
  level: EducationLevel;
  degreeTitle: string;
  institution: string;
  board: string;
  subject: string;
  passingYear: string;
  result: string;
  rollNumber: string;
  registrationNumber: string;
  notes: string;
  documents: EducationDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface PeriodEntry {
  id: string;
  date: string; // YYYY-MM-DD (one record per date)
  flow: PeriodFlow;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalInfo {
  id: 'primary';
  name: string;
  dateOfBirth: string;
  phone: string;
  address: string;
  bloodGroup: BloodGroup;
  photoDataUrl: string;
  updatedAt: string;
}

export interface RewardEntry {
  id: string;
  year: number;
  month: number; // 1 to 12
  title: string;
  date: string; // YYYY-MM-DD
  note: string;
  status: RewardStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorAppointment {
  id: string;
  date: string; // YYYY-MM-DD
  note: string;
}

export type MedicalDocType = 'prescription' | 'blood_report';

export interface DoctorDocument {
  id: string;
  type: MedicalDocType;
  title: string;
  date: string; // YYYY-MM-DD
  fileName: string;
  mimeType: string;
  dataUrl: string;
  note: string;
  createdAt: string;
}

export type MedicineMealTiming =
  | ''
  | 'before_meal'
  | 'after_meal'
  | 'with_meal'
  | 'empty_stomach';

export type MedicineDayPart = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';

export interface DoctorMedicine {
  id: string;
  name: string;
  dosage: string;
  mealTiming?: MedicineMealTiming;
  timingNote: string;
  times: string[]; // ['08:00', '13:00', '21:30']
  timeDayParts?: Record<string, MedicineDayPart>;
  timeMealTimings?: Record<string, MedicineMealTiming>;
  alarmEnabled: boolean;
  reminderPhone?: string;
  fileName?: string;
  mimeType?: string;
  dataUrl?: string;
  createdAt: string;
}

export interface Doctor {
  id: string;
  defaultSlotLabel?: number; // 1, 2, 3 for starter slots
  name: string;
  specialty: string;
  hospital: string;
  phone: string;
  address: string;
  appointments: DoctorAppointment[];
  documents?: DoctorDocument[];
  medicines?: DoctorMedicine[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  dateOfBirth: string;
  phone: string;
  altPhone?: string;
  email?: string;
  bloodGroup: BloodGroup;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  branch: string;
  accountHolderName: string;
  accountNumber: string;
  accountType: BankAccountType;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  id: 'primary';
  language: Language;
  textSize: TextSize;
  pinEnabled: boolean;
  pinSalt: string;
  pinHash: string;
  pinLength: 4 | 6;
  biometricEnabled: boolean;
  biometricCredentialId: string;
  lockAppOnLaunch: boolean;
  lockHealth: boolean;
  lockBank: boolean;
  cycleLengthDays: number;
  periodLengthDays: number;
  periodReminderEnabled: boolean;
  updatedAt: string;
}

export interface BackupPayload {
  app: 'itika-parvin';
  schemaVersion: 1;
  exportedAt: string;
  data: {
    personalInfo: PersonalInfo;
    rewardEntries: RewardEntry[];
    doctors: Doctor[];
    familyMembers: FamilyMember[];
    bankAccounts: BankAccount[];
    periodEntries?: PeriodEntry[];
    educationRecords?: EducationRecord[];
    aimRecords?: AimRecord[];
    preferences?: {
      language: Language;
      textSize: TextSize;
      cycleLengthDays?: number;
      periodLengthDays?: number;
      periodReminderEnabled?: boolean;
    };
  };
}

export type AppScreen =
  | { name: 'home' }
  | { name: 'personal' }
  | { name: 'health' }
  | { name: 'health-month'; year: number; month: number }
  | { name: 'doctors' }
  | { name: 'doctor-detail'; doctorId: string }
  | { name: 'period-cycle' }
  | { name: 'education' }
  | { name: 'aim' }
  | { name: 'family' }
  | { name: 'bank' }
  | { name: 'settings' };

export type LockScope = 'app' | 'health' | 'bank';

export interface AppDataSnapshot {
  personalInfo: PersonalInfo;
  rewardEntries: RewardEntry[];
  doctors: Doctor[];
  familyMembers: FamilyMember[];
  bankAccounts: BankAccount[];
  periodEntries: PeriodEntry[];
  educationRecords: EducationRecord[];
  aimRecords: AimRecord[];
  settings: AppSettings;
}
