import type { BankAccountType, BloodGroup, Language } from '../types/models';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function localizeDigits(value: string | number, lang: Language): string {
  const str = String(value);
  if (lang !== 'bn') return str;
  return str.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MONTHS_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];

export function getMonthName(month: number, lang: Language): string {
  const idx = Math.max(0, Math.min(11, month - 1));
  return lang === 'bn' ? MONTHS_BN[idx] : MONTHS_EN[idx];
}

export function formatDate(isoDate: string, lang: Language): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return isoDate;
  const monthName = getMonthName(month, lang);
  const formatted = `${day} ${monthName} ${year}`;
  return localizeDigits(formatted, lang);
}

export function formatDateTime(iso: string, lang: Language): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const monthName = getMonthName(d.getMonth() + 1, lang);
  const year = d.getFullYear();
  return localizeDigits(`${day} ${monthName} ${year}`, lang);
}

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BANK_ACCOUNT_TYPES: BankAccountType[] = [
  'savings',
  'current',
  'fixed_deposit',
  'dps',
  'other',
];

export async function compressPhotoToDataUrl(file: File, maxSize = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function formatPhoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function sanitizePhoneInput(value: string, maxDigits = 10): string {
  const ascii = value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  return ascii.replace(/\D/g, '').slice(0, maxDigits);
}

export function sanitizePickedPhone(value: string, maxDigits = 10): string {
  const ascii = value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  const digits = ascii.replace(/\D/g, '');
  return digits.length > maxDigits ? digits.slice(-maxDigits) : digits;
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB

export async function readMedicalDocumentFile(file: File): Promise<{
  dataUrl: string;
  mimeType: string;
  fileName: string;
}> {
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isImage && !isPdf) {
    throw new Error('INVALID_FILE_TYPE');
  }

  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('FILE_TOO_LARGE');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('READ_ERROR'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
    return {
      dataUrl,
      mimeType: 'application/pdf',
      fileName: file.name,
    };
  }

  // Keep prescription/report photos crisp and readable while compact for offline IndexedDB
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_ERROR'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('READ_ERROR'));
      img.onload = () => {
        const maxSize = 1400;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('READ_ERROR'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

  return {
    dataUrl,
    mimeType: 'image/jpeg',
    fileName: file.name,
  };
}

export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName || 'document';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function formatSmsHref(phone: string, body?: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!body) return `sms:${cleaned}`;
  return `sms:${cleaned}?body=${encodeURIComponent(body)}`;
}

export function formatWhatsAppHref(phone: string, body?: string): string {
  const ascii = phone.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  let digits = ascii.replace(/\D/g, '');
  if (digits.length === 10) {
    if (/^1[3-9]/.test(digits)) {
      digits = `880${digits}`;
    } else if (/^[6-9]/.test(digits)) {
      digits = `91${digits}`;
    }
  } else if (digits.length === 11 && /^01[3-9]/.test(digits)) {
    digits = `88${digits}`;
  }
  const base = `https://wa.me/${digits}`;
  if (!body) return base;
  return `${base}?text=${encodeURIComponent(body)}`;
}

export function getBirthdayInfo(isoDob: string): {
  daysUntil: number;
  nextAge: number | null;
  month: number;
  day: number;
} | null {
  if (!isoDob) return null;
  const parts = isoDob.split('-').map(Number);
  if (parts.length !== 3) return null;
  const [birthYear, birthMonth, birthDay] = parts;
  if (!birthMonth || !birthDay) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  let target = new Date(now.getFullYear(), birthMonth - 1, birthDay, 12, 0, 0);

  if (target.getTime() < today.getTime()) {
    target = new Date(now.getFullYear() + 1, birthMonth - 1, birthDay, 12, 0, 0);
  }

  const daysUntil = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const nextAge = birthYear >= 1900 && birthYear <= now.getFullYear() ? target.getFullYear() - birthYear : null;
  return { daysUntil, nextAge, month: birthMonth, day: birthDay };
}

export function getAgeBreakdown(isoDob: string): {
  years: number;
  months: number;
  days: number;
  totalDays: number;
} | null {
  if (!isoDob) return null;
  const parts = isoDob.split('-').map(Number);
  if (parts.length !== 3) return null;
  const [y, m, d] = parts;
  if (!y || !m || !d || y < 1900) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  const birth = new Date(y, m - 1, d, 12, 0, 0);
  if (Number.isNaN(birth.getTime()) || birth.getTime() > today.getTime()) {
    return null;
  }

  const totalDays = Math.round((today.getTime() - birth.getTime()) / (1000 * 60 * 60 * 24));

  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();
  let days = today.getDate() - birth.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return { years, months, days, totalDays };
}

function escapeVCard(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

export function downloadMemberVCard(member: {
  name: string;
  relation?: string;
  dateOfBirth?: string;
  phone?: string;
  altPhone?: string;
  email?: string;
  notes?: string;
}): void {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(member.name)}`,
  ];
  if (member.phone) lines.push(`TEL;TYPE=CELL:${member.phone.replace(/[^\d+]/g, '')}`);
  if (member.altPhone) lines.push(`TEL;TYPE=HOME:${member.altPhone.replace(/[^\d+]/g, '')}`);
  if (member.email) lines.push(`EMAIL:${escapeVCard(member.email)}`);
  if (member.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(member.dateOfBirth)) {
    lines.push(`BDAY:${member.dateOfBirth}`);
  }
  const noteParts = [member.relation || null, member.notes || null].filter(Boolean);
  if (noteParts.length > 0) lines.push(`NOTE:${escapeVCard(noteParts.join(' - '))}`);
  lines.push('END:VCARD');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (member.name || 'contact').trim().replace(/[^a-z0-9\u0980-\u09FF]+/gi, '_');
  a.href = url;
  a.download = `${safeName}.vcf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

