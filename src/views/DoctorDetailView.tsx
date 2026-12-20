import React, { useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarDays,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  FlaskConical,
  MessageSquare,
  Phone,
  Pill,
  Plus,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  Doctor,
  DoctorDocument,
  DoctorMedicine,
  Language,
  MedicalDocType,
  MedicineDayPart,
  MedicineMealTiming,
} from '../types/models';
import { getStrings } from '../i18n/translations';
import {
  downloadDataUrl,
  formatDate,
  formatPhoneHref,
  formatSmsHref,
  getTodayIso,
  localizeDigits,
  readMedicalDocumentFile,
  sanitizePhoneInput,
} from '../utils/format';
import {
  DAY_PARTS,
  formatTime12h,
  getDayPartDefaults,
  inferDayPartFromHour24,
  to24hTime,
} from '../utils/medicineAlarm';
import { createId } from '../db/localDb';
import { ModalSheet } from '../components/ModalSheet';

interface DoctorDetailViewProps {
  lang: Language;
  doctor: Doctor;
  slotIndex: number;
  onUpdateDoctor: (doctor: Doctor) => Promise<void>;
  onDeleteRequest: (doctor: Doctor) => void;
  onDeleteDocumentRequest: (doctor: Doctor, doc: DoctorDocument) => void;
  onDeleteMedicineRequest: (doctor: Doctor, med: DoctorMedicine) => void;
  onTestMedicineAlarm: (doctor: Doctor, med: DoctorMedicine) => void;
}

export const DoctorDetailView: React.FC<DoctorDetailViewProps> = ({
  lang,
  doctor,
  slotIndex,
  onUpdateDoctor,
  onDeleteRequest,
  onDeleteDocumentRequest,
  onDeleteMedicineRequest,
  onTestMedicineAlarm,
}) => {
  const t = getStrings(lang);
  const [editOpen, setEditOpen] = useState(false);
  const [apptOpen, setApptOpen] = useState(false);
  const [uploadType, setUploadType] = useState<MedicalDocType | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    date?: string;
    fileName?: string;
    mimeType: string;
    dataUrl: string;
    note?: string;
  } | null>(null);

  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [draftDayPart, setDraftDayPart] = useState<MedicineDayPart>('morning');
  const [draftHour, setDraftHour] = useState(8);
  const [draftMinute, setDraftMinute] = useState(0);
  const [draftMeridiem, setDraftMeridiem] = useState<'AM' | 'PM'>('AM');
  const [medForm, setMedForm] = useState<{
    name: string;
    dosage: string;
    mealTiming: MedicineMealTiming;
    timingNote: string;
    times: string[];
    timeDayParts: Record<string, MedicineDayPart>;
    timeMealTimings: Record<string, MedicineMealTiming>;
    alarmEnabled: boolean;
    reminderPhone: string;
    fileName: string;
    mimeType: string;
    dataUrl: string;
  }>({
    name: '',
    dosage: '',
    mealTiming: 'after_meal',
    timingNote: '',
    times: ['08:00'],
    timeDayParts: { '08:00': 'morning' },
    timeMealTimings: {},
    alarmEnabled: true,
    reminderPhone: '',
    fileName: '',
    mimeType: '',
    dataUrl: '',
  });
  const [medError, setMedError] = useState('');
  const medFileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    name: doctor.name,
    specialty: doctor.specialty,
    hospital: doctor.hospital,
    phone: doctor.phone,
    address: doctor.address,
    notes: doctor.notes,
  });
  const [apptForm, setApptForm] = useState({
    date: getTodayIso(),
    note: '',
  });
  const [docForm, setDocForm] = useState<{
    title: string;
    date: string;
    note: string;
    fileName: string;
    mimeType: string;
    dataUrl: string;
  }>({
    title: '',
    date: getTodayIso(),
    note: '',
    fileName: '',
    mimeType: '',
    dataUrl: '',
  });
  const [docError, setDocError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const displayTitle = doctor.name || t.doctorSlot(doctor.defaultSlotLabel ?? slotIndex + 1);
  const allDocs = doctor.documents ?? [];
  const prescriptions = allDocs.filter((d) => d.type === 'prescription');
  const bloodReports = allDocs.filter((d) => d.type === 'blood_report');
  const medicines = doctor.medicines ?? [];

  const openEdit = () => {
    setForm({
      name: doctor.name,
      specialty: doctor.specialty,
      hospital: doctor.hospital,
      phone: doctor.phone,
      address: doctor.address,
      notes: doctor.notes,
    });
    setEditOpen(true);
  };

  const openUploadModal = (type: MedicalDocType) => {
    setUploadType(type);
    setDocForm({
      title: '',
      date: getTodayIso(),
      note: '',
      fileName: '',
      mimeType: '',
      dataUrl: '',
    });
    setDocError('');
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDocError('');
    try {
      const processed = await readMedicalDocumentFile(file);
      const baseName = processed.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setDocForm((prev) => ({
        ...prev,
        ...processed,
        title: prev.title || baseName,
      }));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'FILE_TOO_LARGE') setDocError(t.docFileTooLarge);
      else setDocError(t.docFileInvalid);
    }
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadType) return;
    if (!docForm.dataUrl) {
      setDocError(t.docFileRequired);
      return;
    }
    setSaving(true);
    try {
      const newDoc: DoctorDocument = {
        id: createId('doc'),
        type: uploadType,
        title:
          docForm.title.trim() ||
          docForm.fileName ||
          (uploadType === 'prescription' ? t.prescriptionsTitle : t.bloodReportsTitle),
        date: docForm.date || getTodayIso(),
        fileName: docForm.fileName,
        mimeType: docForm.mimeType,
        dataUrl: docForm.dataUrl,
        note: docForm.note.trim(),
        createdAt: new Date().toISOString(),
      };
      const nextDocs = [newDoc, ...allDocs].sort((a, b) =>
        (b.date || '').localeCompare(a.date || '')
      );
      await onUpdateDoctor({ ...doctor, documents: nextDocs });
      setUploadType(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateDoctor({
        ...doctor,
        name: form.name.trim(),
        specialty: form.specialty.trim(),
        hospital: form.hospital.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        notes: form.notes.trim(),
      });
      setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAddAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptForm.date) return;
    setSaving(true);
    try {
      const nextAppts = [
        { id: createId('appt'), date: apptForm.date, note: apptForm.note.trim() },
        ...doctor.appointments,
      ].sort((a, b) => b.date.localeCompare(a.date));
      await onUpdateDoctor({ ...doctor, appointments: nextAppts });
      setApptForm({ date: getTodayIso(), note: '' });
      setApptOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAppointment = async (apptId: string) => {
    const nextAppts = doctor.appointments.filter((a) => a.id !== apptId);
    await onUpdateDoctor({ ...doctor, appointments: nextAppts });
  };

  const openAddMedicine = () => {
    setEditingMedId(null);
    setDraftDayPart('morning');
    setDraftHour(8);
    setDraftMinute(0);
    setDraftMeridiem('AM');
    setMedForm({
      name: '',
      dosage: '',
      mealTiming: 'after_meal',
      timingNote: '',
      times: ['08:00'],
      timeDayParts: { '08:00': 'morning' },
      timeMealTimings: {},
      alarmEnabled: true,
      reminderPhone: doctor.phone ? sanitizePhoneInput(doctor.phone) : '',
      fileName: '',
      mimeType: '',
      dataUrl: '',
    });
    setMedError('');
    setMedModalOpen(true);
  };

  const openEditMedicine = (med: DoctorMedicine) => {
    setEditingMedId(med.id);
    setDraftDayPart('morning');
    setDraftHour(8);
    setDraftMinute(0);
    setDraftMeridiem('AM');
    const initialTimes = med.times.length > 0 ? [...med.times] : ['08:00'];
    const initialParts: Record<string, MedicineDayPart> = {};
    const initialMeals: Record<string, MedicineMealTiming> = {};
    for (const tm of initialTimes) {
      const hr = Number(tm.split(':')[0] ?? 8);
      initialParts[tm] = med.timeDayParts?.[tm] ?? inferDayPartFromHour24(hr);
      if (med.timeMealTimings?.[tm]) {
        initialMeals[tm] = med.timeMealTimings[tm];
      }
    }
    setMedForm({
      name: med.name,
      dosage: med.dosage,
      mealTiming: med.mealTiming ?? '',
      timingNote: med.timingNote,
      times: initialTimes,
      timeDayParts: initialParts,
      timeMealTimings: initialMeals,
      alarmEnabled: med.alarmEnabled,
      reminderPhone: med.reminderPhone ? sanitizePhoneInput(med.reminderPhone) : '',
      fileName: med.fileName ?? '',
      mimeType: med.mimeType ?? '',
      dataUrl: med.dataUrl ?? '',
    });
    setMedError('');
    setMedModalOpen(true);
  };

  const handleSelectDayPart = (part: MedicineDayPart) => {
    const def = getDayPartDefaults(part);
    setDraftDayPart(part);
    setDraftHour(def.hour12);
    setDraftMinute(def.minute);
    setDraftMeridiem(def.meridiem);
  };

  const handleMedFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMedError('');
    try {
      const processed = await readMedicalDocumentFile(file);
      const baseName = processed.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setMedForm((prev) => ({
        ...prev,
        ...processed,
        name: prev.name || baseName,
      }));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'FILE_TOO_LARGE') setMedError(t.docFileTooLarge);
      else setMedError(t.docFileInvalid);
    }
  };

  const applySchedulePreset = (slots: Array<{ time: string; part: MedicineDayPart }>) => {
    setMedError('');
    const nextTimes = slots.map((s) => s.time).sort();
    const nextParts: Record<string, MedicineDayPart> = {};
    for (const s of slots) {
      nextParts[s.time] = s.part;
    }
    setMedForm((prev) => ({
      ...prev,
      times: nextTimes,
      timeDayParts: nextParts,
      timeMealTimings: {},
    }));
  };

  const handleAddMedTime = () => {
    const nextTime = to24hTime(draftHour, draftMinute, draftMeridiem);
    setMedError('');
    setMedForm((prev) => {
      if (prev.times.includes(nextTime)) {
        setMedError(t.medicineTimeDuplicate);
        return prev;
      }
      return {
        ...prev,
        times: [...prev.times, nextTime].sort(),
        timeDayParts: {
          ...prev.timeDayParts,
          [nextTime]: draftDayPart,
        },
      };
    });
  };

  const handleRemoveMedTime = (timeToRemove: string) => {
    setMedForm((prev) => {
      const nextParts = { ...prev.timeDayParts };
      const nextMeals = { ...prev.timeMealTimings };
      delete nextParts[timeToRemove];
      delete nextMeals[timeToRemove];
      return {
        ...prev,
        times: prev.times.filter((tm) => tm !== timeToRemove),
        timeDayParts: nextParts,
        timeMealTimings: nextMeals,
      };
    });
  };

  const handleUpdateTimeMeal = (timeKey: string, meal: MedicineMealTiming) => {
    setMedForm((prev) => {
      const nextMeals = { ...prev.timeMealTimings };
      if (!meal) {
        delete nextMeals[timeKey];
      } else {
        nextMeals[timeKey] = meal;
      }
      return { ...prev, timeMealTimings: nextMeals };
    });
  };

  const handleSaveMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medForm.name.trim()) {
      setMedError(t.medicineNameRequired);
      return;
    }
    setSaving(true);
    try {
      const existing = medicines.find((m) => m.id === editingMedId);
      const cleanTimes = Array.from(
        new Set(medForm.times.filter((tm) => /^\d{2}:\d{2}$/.test(tm)))
      ).sort();
      const cleanParts: Record<string, MedicineDayPart> = {};
      const cleanMeals: Record<string, MedicineMealTiming> = {};
      for (const tm of cleanTimes) {
        if (medForm.timeDayParts[tm]) cleanParts[tm] = medForm.timeDayParts[tm];
        if (medForm.timeMealTimings[tm]) cleanMeals[tm] = medForm.timeMealTimings[tm];
      }
      const record: DoctorMedicine = {
        id: editingMedId ?? createId('med'),
        name: medForm.name.trim(),
        dosage: medForm.dosage.trim(),
        mealTiming: medForm.mealTiming || undefined,
        timingNote: medForm.timingNote.trim(),
        times: cleanTimes,
        timeDayParts: Object.keys(cleanParts).length > 0 ? cleanParts : undefined,
        timeMealTimings: Object.keys(cleanMeals).length > 0 ? cleanMeals : undefined,
        alarmEnabled: medForm.alarmEnabled && cleanTimes.length > 0,
        reminderPhone: sanitizePhoneInput(medForm.reminderPhone) || undefined,
        fileName: medForm.dataUrl ? medForm.fileName || undefined : undefined,
        mimeType: medForm.dataUrl ? medForm.mimeType || undefined : undefined,
        dataUrl: medForm.dataUrl || undefined,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      const nextMeds = editingMedId
        ? medicines.map((m) => (m.id === editingMedId ? record : m))
        : [record, ...medicines];
      await onUpdateDoctor({ ...doctor, medicines: nextMeds });
      setMedModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMedicineAlarm = async (med: DoctorMedicine) => {
    const nextMeds = medicines.map((m) =>
      m.id === med.id ? { ...m, alarmEnabled: !m.alarmEnabled } : m
    );
    await onUpdateDoctor({ ...doctor, medicines: nextMeds });
  };

  const renderDocList = (items: DoctorDocument[], emptyLabel: string, type: MedicalDocType) => {
    if (items.length === 0) {
      return <p className="text-base text-ink-muted py-2">{emptyLabel}</p>;
    }
    const accentColor = type === 'blood_report' ? 'text-danger bg-danger-soft' : 'text-accent bg-accent-soft';
    return (
      <div className="space-y-3">
        {items.map((doc) => {
          const isImage = doc.mimeType.startsWith('image/');
          return (
            <div
              key={doc.id}
              className="p-4 rounded-xl bg-canvas/70 border border-border-hairline flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <button
                type="button"
                onClick={() => setPreviewDoc(doc)}
                className="flex items-start gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                {isImage ? (
                  <img
                    src={doc.dataUrl}
                    alt={doc.title}
                    className="w-16 h-16 rounded-xl object-cover border border-border-hairline bg-white shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    className={`w-16 h-16 rounded-xl flex flex-col items-center justify-center shrink-0 ${accentColor}`}
                  >
                    <FileText className="w-6 h-6" aria-hidden="true" />
                    <span className="text-[11px] font-bold mt-0.5">PDF</span>
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-lg font-bold text-ink leading-snug truncate">{doc.title}</p>
                  <p className="text-sm text-ink-muted tabular-nums">
                    {doc.date ? formatDate(doc.date, lang) : t.notSet}
                    {doc.fileName ? ` · ${doc.fileName}` : ''}
                  </p>
                  {doc.note && (
                    <p className="text-base text-ink-secondary line-clamp-2">{doc.note}</p>
                  )}
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(doc)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-surface border border-border-strong text-ink font-semibold text-sm hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <Eye className="w-4 h-4" aria-hidden="true" />
                  <span>{t.viewFile}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadDataUrl(doc.dataUrl, doc.fileName || `${doc.title}.${isImage ? 'jpg' : 'pdf'}`)}
                  aria-label={t.downloadFile}
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl bg-surface border border-border-strong text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteDocumentRequest(doctor, doc)}
                  aria-label={t.delete}
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {doctor.defaultSlotLabel && doctor.name && (
            <p className="text-sm font-medium text-ink-muted">
              {t.doctorSlot(doctor.defaultSlotLabel)}
            </p>
          )}
          <h1 className="text-3xl font-bold text-ink leading-tight">{displayTitle}</h1>
          {doctor.specialty && (
            <p className="mt-1 text-lg text-ink-secondary">{doctor.specialty}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={openEdit}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
          >
            <Edit3 className="w-5 h-5" aria-hidden="true" />
            <span>{t.edit}</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteRequest(doctor)}
            aria-label={t.delete}
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] px-3 rounded-xl border border-danger/30 text-danger hover:bg-danger-soft transition-colors cursor-pointer"
          >
            <Trash2 className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Prominent Call CTA */}
      {doctor.phone && (
        <a
          href={formatPhoneHref(doctor.phone)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-3 min-h-[56px] px-7 rounded-2xl bg-done text-white font-bold text-lg hover:bg-done/90 transition-colors tabular-nums"
        >
          <Phone className="w-6 h-6" aria-hidden="true" />
          <span>
            {t.callDoctor} · {localizeDigits(doctor.phone, lang)}
          </span>
        </a>
      )}

      {/* Details Card */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
          <div>
            <dt className="text-sm font-medium text-ink-muted">{t.hospitalLabel}</dt>
            <dd className="mt-1 text-lg text-ink">{doctor.hospital || t.notSet}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-ink-muted">{t.phoneLabel}</dt>
            <dd className="mt-1 text-lg text-ink tabular-nums">
              {doctor.phone ? localizeDigits(doctor.phone, lang) : t.notSet}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-sm font-medium text-ink-muted">{t.addressLabel}</dt>
            <dd className="mt-1 text-lg text-ink leading-relaxed">{doctor.address || t.notSet}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-sm font-medium text-ink-muted">{t.notesLabel}</dt>
            <dd className="mt-1 text-lg text-ink leading-relaxed whitespace-pre-wrap">
              {doctor.notes || t.notSet}
            </dd>
          </div>
        </dl>
      </section>

      {/* Prescriptions Section */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink flex items-center gap-2">
            <FileText className="w-5 h-5 text-accent" aria-hidden="true" />
            <span>{t.prescriptionsTitle}</span>
            <span className="text-base font-medium text-ink-muted tabular-nums">
              ({localizeDigits(prescriptions.length, lang)})
            </span>
          </h2>
          <button
            type="button"
            onClick={() => openUploadModal('prescription')}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-xl bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
          >
            <Upload className="w-5 h-5" aria-hidden="true" />
            <span>{t.uploadPrescription}</span>
          </button>
        </div>
        {renderDocList(prescriptions, t.noPrescriptions, 'prescription')}
      </section>

      {/* Medicines & Daily Alarms Section */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink flex items-center gap-2">
            <Pill className="w-5 h-5 text-done" aria-hidden="true" />
            <span>{t.medicinesTitle}</span>
            <span className="text-base font-medium text-ink-muted tabular-nums">
              ({localizeDigits(medicines.length, lang)})
            </span>
          </h2>
          <button
            type="button"
            onClick={openAddMedicine}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-xl bg-done-soft text-done font-semibold text-base hover:bg-done hover:text-white transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>{t.addMedicine}</span>
          </button>
        </div>

        <p className="text-sm text-ink-muted leading-relaxed">{t.medicineOfflineNote}</p>

        {medicines.length === 0 ? (
          <p className="text-base text-ink-muted py-2">{t.noMedicines}</p>
        ) : (
          <div className="space-y-3">
            {medicines.map((med) => {
              const hasFile = !!med.dataUrl && !!med.mimeType;
              const isImage = hasFile && med.mimeType!.startsWith('image/');
              const mealLabel = med.mealTiming ? t.medicineMealTimings[med.mealTiming] : '';
              const combinedTimingNote = [mealLabel, med.timingNote].filter(Boolean).join(' · ');
              const timeSummary = med.times
                .map((tm) => formatTime12h(tm, lang, med.timeDayParts?.[tm]))
                .join(', ');
              const smsBody = t.medicineSmsBody(
                med.name,
                med.dosage,
                timeSummary || '-',
                combinedTimingNote
              );
              const smsPhone = med.reminderPhone || doctor.phone || '';

              return (
                <div
                  key={med.id}
                  className="p-4 rounded-xl bg-canvas/70 border border-border-hairline space-y-3"
                >
                  <div className="flex items-start gap-3.5">
                    {hasFile ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            title: med.name,
                            fileName: med.fileName,
                            mimeType: med.mimeType!,
                            dataUrl: med.dataUrl!,
                            note: [med.dosage, mealLabel, med.timingNote].filter(Boolean).join(' · '),
                          })
                        }
                        className="shrink-0 cursor-pointer"
                        aria-label={t.viewFile}
                      >
                        {isImage ? (
                          <img
                            src={med.dataUrl}
                            alt={med.name}
                            className="w-16 h-16 rounded-xl object-cover border border-border-hairline bg-white"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-done-soft text-done flex flex-col items-center justify-center">
                            <FileText className="w-6 h-6" aria-hidden="true" />
                            <span className="text-[11px] font-bold mt-0.5">PDF</span>
                          </div>
                        )}
                      </button>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-done-soft text-done flex items-center justify-center shrink-0">
                        <Pill className="w-6 h-6" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-lg font-bold text-ink leading-snug break-words">
                          {med.name}
                        </h3>
                        {med.times.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleToggleMedicineAlarm(med)}
                            className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer shrink-0 ${
                              med.alarmEnabled
                                ? 'bg-done text-white'
                                : 'bg-surface border border-border-strong text-ink-muted'
                            }`}
                          >
                            {med.alarmEnabled ? (
                              <Bell className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <BellOff className="w-4 h-4" aria-hidden="true" />
                            )}
                            <span>{med.alarmEnabled ? t.medicineAlarmOn : t.medicineAlarmOff}</span>
                          </button>
                        )}
                      </div>

                      {(mealLabel || med.dosage || med.timingNote || med.times.length > 0) && (
                        <div className="flex flex-wrap items-center gap-2 text-base text-ink-secondary">
                          {med.times.length > 0 && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-sm font-semibold bg-surface border border-border-hairline text-ink tabular-nums">
                              {t.medicineTimesPerDay(med.times.length)}
                            </span>
                          )}
                          {mealLabel && (
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-sm font-semibold ${
                                med.mealTiming === 'before_meal' ||
                                med.mealTiming === 'empty_stomach'
                                  ? 'bg-accent-soft text-accent'
                                  : 'bg-done-soft text-done'
                              }`}
                            >
                              {mealLabel}
                            </span>
                          )}
                          {(med.dosage || med.timingNote) && (
                            <span>
                              {[med.dosage, med.timingNote].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </div>
                      )}

                      {med.times.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {med.times.map((tm) => {
                            const slotMeal = med.timeMealTimings?.[tm];
                            const slotMealLabel = slotMeal ? t.medicineMealTimings[slotMeal] : '';
                            return (
                              <span
                                key={tm}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-border-hairline text-sm font-semibold text-ink tabular-nums"
                              >
                                <Clock className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                                <span>
                                  {formatTime12h(tm, lang, med.timeDayParts?.[tm])}
                                  {slotMealLabel && slotMeal !== med.mealTiming
                                    ? ` · ${slotMealLabel}`
                                    : ''}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-hairline">
                    <button
                      type="button"
                      onClick={() => onTestMedicineAlarm(doctor, med)}
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-accent-soft text-accent font-semibold text-sm hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span>{t.medicineTestAlarm}</span>
                    </button>

                    <a
                      href={formatSmsHref(smsPhone, smsBody)}
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-done-soft text-done font-semibold text-sm hover:bg-done hover:text-white transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" aria-hidden="true" />
                      <span>{t.medicineSmsReminderBtn}</span>
                    </a>

                    {hasFile && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            title: med.name,
                            fileName: med.fileName,
                            mimeType: med.mimeType!,
                            dataUrl: med.dataUrl!,
                            note: [med.dosage, mealLabel, med.timingNote].filter(Boolean).join(' · '),
                          })
                        }
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-surface border border-border-strong text-ink font-semibold text-sm hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" aria-hidden="true" />
                        <span>{t.viewFile}</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1 ml-auto">
                      <button
                        type="button"
                        onClick={() => openEditMedicine(med)}
                        aria-label={t.edit}
                        className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMedicineRequest(doctor, med)}
                        aria-label={t.delete}
                        className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Blood Reports Section */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-danger" aria-hidden="true" />
            <span>{t.bloodReportsTitle}</span>
            <span className="text-base font-medium text-ink-muted tabular-nums">
              ({localizeDigits(bloodReports.length, lang)})
            </span>
          </h2>
          <button
            type="button"
            onClick={() => openUploadModal('blood_report')}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-xl bg-danger-soft text-danger font-semibold text-base hover:bg-danger hover:text-white transition-colors cursor-pointer"
          >
            <Upload className="w-5 h-5" aria-hidden="true" />
            <span>{t.uploadBloodReport}</span>
          </button>
        </div>
        {renderDocList(bloodReports, t.noBloodReports, 'blood_report')}
      </section>

      {/* Appointments Section */}
      <section className="p-6 rounded-2xl bg-surface border border-border-hairline space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-accent" aria-hidden="true" />
            <span>{t.appointmentsTitle}</span>
          </h2>
          <button
            type="button"
            onClick={() => setApptOpen(true)}
            className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-xl bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>{t.addAppointment}</span>
          </button>
        </div>

        {doctor.appointments.length === 0 ? (
          <p className="text-base text-ink-muted py-2">{t.noAppointments}</p>
        ) : (
          <ul className="divide-y divide-border-hairline">
            {doctor.appointments.map((appt) => (
              <li
                key={appt.id}
                className="py-3.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-lg font-semibold text-ink tabular-nums">
                    {formatDate(appt.date, lang)}
                  </p>
                  {appt.note && (
                    <p className="text-base text-ink-secondary">{appt.note}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAppointment(appt.id)}
                  aria-label={t.delete}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-danger hover:bg-danger-soft transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Upload Prescription / Blood Report Modal */}
      <ModalSheet
        open={!!uploadType}
        title={uploadType === 'blood_report' ? t.uploadBloodReport : t.uploadPrescription}
        onClose={() => setUploadType(null)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSaveDocument} className="space-y-4">
          <div className="space-y-2">
            <span className="text-base font-semibold text-ink">{t.docFileLabel} *</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf,.pdf"
              onChange={handleFilePicked}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[56px] px-4 rounded-xl border-2 border-dashed border-border-strong bg-surface-subtle text-ink font-semibold text-base flex items-center justify-center gap-2.5 hover:border-accent hover:text-accent transition-colors cursor-pointer"
            >
              <Upload className="w-5 h-5" aria-hidden="true" />
              <span>{docForm.dataUrl ? t.changeFileBtn : t.chooseFileBtn}</span>
            </button>

            {docForm.dataUrl && (
              <div className="pt-2 flex items-center gap-3">
                {docForm.mimeType.startsWith('image/') ? (
                  <img
                    src={docForm.dataUrl}
                    alt={docForm.fileName}
                    className="w-20 h-20 rounded-xl object-cover border border-border-hairline bg-white shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <FileText className="w-7 h-7" aria-hidden="true" />
                  </div>
                )}
                <p className="text-sm text-ink-secondary break-all">{docForm.fileName}</p>
              </div>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.docTitleLabel}</span>
            <input
              type="text"
              placeholder={
                uploadType === 'blood_report'
                  ? t.docTitlePlaceholderReport
                  : t.docTitlePlaceholderPrescription
              }
              value={docForm.title}
              onChange={(e) => setDocForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.docDateLabel}</span>
            <input
              type="date"
              value={docForm.date}
              onChange={(e) => setDocForm((p) => ({ ...p, date: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.notesLabel}</span>
            <textarea
              rows={2}
              placeholder={t.docNotePlaceholder}
              value={docForm.note}
              onChange={(e) => setDocForm((p) => ({ ...p, note: e.target.value }))}
              className="w-full p-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none resize-y"
            />
          </label>

          {docError && (
            <p role="alert" className="text-base font-medium text-danger">
              {docError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => setUploadType(null)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Full Preview Modal */}
      <ModalSheet
        open={!!previewDoc}
        title={previewDoc?.title ?? ''}
        onClose={() => setPreviewDoc(null)}
        closeLabel={t.close}
      >
        {previewDoc && (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted tabular-nums">
              {previewDoc.date ? formatDate(previewDoc.date, lang) : ''}
              {previewDoc.fileName ? ` · ${previewDoc.fileName}` : ''}
            </p>

            {previewDoc.mimeType.startsWith('image/') ? (
              <div className="rounded-xl overflow-hidden border border-border-hairline bg-canvas">
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.title}
                  className="w-full h-auto object-contain max-h-[65dvh]"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden border border-border-hairline bg-canvas">
                <iframe
                  title={previewDoc.title}
                  src={previewDoc.dataUrl}
                  className="w-full h-[55dvh] bg-white"
                />
              </div>
            )}

            {previewDoc.note && (
              <p className="text-base text-ink-secondary leading-relaxed whitespace-pre-wrap">
                {previewDoc.note}
              </p>
            )}

            <button
              type="button"
              onClick={() =>
                downloadDataUrl(
                  previewDoc.dataUrl,
                  previewDoc.fileName ||
                    `${previewDoc.title}.${previewDoc.mimeType.startsWith('image/') ? 'jpg' : 'pdf'}`
                )
              }
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <Download className="w-5 h-5" aria-hidden="true" />
              <span>{t.downloadFile}</span>
            </button>
          </div>
        )}
      </ModalSheet>

      {/* Edit Doctor Modal */}
      <ModalSheet
        open={editOpen}
        title={t.editDoctor}
        onClose={() => setEditOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSaveDoctor} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.doctorName}</span>
            <input
              type="text"
              placeholder={t.doctorNamePlaceholder}
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.specialtyLabel}</span>
              <input
                type="text"
                placeholder={t.specialtyPlaceholder}
                value={form.specialty}
                onChange={(e) => setForm((p) => ({ ...p, specialty: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.phoneLabel}</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: sanitizePhoneInput(e.target.value) }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none tabular-nums"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.hospitalLabel}</span>
            <input
              type="text"
              placeholder={t.hospitalPlaceholder}
              value={form.hospital}
              onChange={(e) => setForm((p) => ({ ...p, hospital: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.addressLabel}</span>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.notesLabel}</span>
            <textarea
              rows={3}
              placeholder={t.notesPlaceholder}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full p-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none resize-y"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Add Appointment Modal */}
      <ModalSheet
        open={apptOpen}
        title={t.addAppointment}
        onClose={() => setApptOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleAddAppointment} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.appointmentDate} *</span>
            <input
              type="date"
              required
              value={apptForm.date}
              onChange={(e) => setApptForm((p) => ({ ...p, date: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.appointmentNote}</span>
            <input
              type="text"
              placeholder={t.appointmentNotePlaceholder}
              value={apptForm.note}
              onChange={(e) => setApptForm((p) => ({ ...p, note: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => setApptOpen(false)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Add / Edit Medicine & Alarm Modal */}
      <ModalSheet
        open={medModalOpen}
        title={editingMedId ? t.editMedicine : t.addMedicine}
        onClose={() => setMedModalOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSaveMedicine} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.medicineNameLabel} *</span>
            <input
              type="text"
              required
              placeholder={t.medicineNamePlaceholder}
              value={medForm.name}
              onChange={(e) => setMedForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.medicineDosageLabel}</span>
              <input
                type="text"
                placeholder={t.medicineDosagePlaceholder}
                value={medForm.dosage}
                onChange={(e) => setMedForm((p) => ({ ...p, dosage: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.medicineTimingLabel}</span>
              <input
                type="text"
                placeholder={t.medicineTimingPlaceholder}
                value={medForm.timingNote}
                onChange={(e) => setMedForm((p) => ({ ...p, timingNote: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          {/* Before or After Meal Selector */}
          <div className="space-y-2">
            <span className="text-base font-semibold text-ink">{t.medicineMealTimingLabel}</span>
            <div className="grid grid-cols-2 gap-2">
              {(['before_meal', 'after_meal', 'with_meal', 'empty_stomach'] as const).map(
                (opt) => {
                  const active = medForm.mealTiming === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setMedForm((p) => ({
                          ...p,
                          mealTiming: p.mealTiming === opt ? '' : opt,
                        }))
                      }
                      className={`min-h-[48px] px-3 rounded-xl border text-base font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-done text-white border-done'
                          : 'bg-surface border-border-strong text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      {t.medicineMealTimings[opt]}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          <div className="space-y-3">
            <span className="text-base font-semibold text-ink">{t.medicineAlarmTimesLabel}</span>

            {/* Quick 1 / 2 / 3 / 4 Times a Day Presets */}
            <div className="p-3.5 rounded-2xl bg-accent-soft/50 border border-accent/25 space-y-2">
              <span className="text-sm font-semibold text-ink">
                {t.medicineQuickPresetLabel}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    {
                      key: '1',
                      label: t.medicinePreset1,
                      slots: [{ time: '08:00', part: 'morning' as MedicineDayPart }],
                    },
                    {
                      key: '2',
                      label: t.medicinePreset2,
                      slots: [
                        { time: '08:00', part: 'morning' as MedicineDayPart },
                        { time: '21:30', part: 'night' as MedicineDayPart },
                      ],
                    },
                    {
                      key: '3-noon',
                      label: t.medicinePreset3Noon,
                      slots: [
                        { time: '08:00', part: 'morning' as MedicineDayPart },
                        { time: '13:00', part: 'noon' as MedicineDayPart },
                        { time: '21:30', part: 'night' as MedicineDayPart },
                      ],
                    },
                    {
                      key: '3-eve',
                      label: t.medicinePreset3Eve,
                      slots: [
                        { time: '08:00', part: 'morning' as MedicineDayPart },
                        { time: '18:30', part: 'evening' as MedicineDayPart },
                        { time: '21:30', part: 'night' as MedicineDayPart },
                      ],
                    },
                    {
                      key: '4',
                      label: t.medicinePreset4,
                      slots: [
                        { time: '08:00', part: 'morning' as MedicineDayPart },
                        { time: '13:00', part: 'noon' as MedicineDayPart },
                        { time: '18:30', part: 'evening' as MedicineDayPart },
                        { time: '21:30', part: 'night' as MedicineDayPart },
                      ],
                    },
                  ] as const
                ).map((preset) => {
                  const presetKey = preset.slots.map((s) => s.time).sort().join(',');
                  const currentKey = [...medForm.times].sort().join(',');
                  const isActive = presetKey === currentKey;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => applySchedulePreset([...preset.slots])}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold text-left transition-colors cursor-pointer ${
                        preset.key === '4' ? 'sm:col-span-2' : ''
                      } ${
                        isActive
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-surface border-border-strong text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Times List with Per-Time Before/After Meal */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink">
                  {t.medicineSelectedTimesLabel(medForm.times.length)}
                </span>
              </div>
              {medForm.times.length === 0 ? (
                <p className="text-sm text-ink-muted">{t.medicineNoTimeYet}</p>
              ) : (
                <div className="space-y-2">
                  {medForm.times.map((tm, idx) => {
                    const effectiveMeal = medForm.timeMealTimings[tm] ?? medForm.mealTiming ?? '';
                    return (
                      <div
                        key={tm}
                        className="p-2.5 rounded-xl bg-surface-subtle border border-border-hairline flex flex-wrap items-center gap-2"
                      >
                        <span className="w-6 h-6 rounded-lg bg-accent-soft text-accent text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {localizeDigits(idx + 1, lang)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sm font-bold text-ink tabular-nums min-w-0">
                          <Clock className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                          <span>{formatTime12h(tm, lang, medForm.timeDayParts[tm])}</span>
                        </span>
                        <select
                          aria-label={t.medicineMealTimingLabel}
                          value={effectiveMeal}
                          onChange={(e) =>
                            handleUpdateTimeMeal(tm, e.target.value as MedicineMealTiming)
                          }
                          className="ml-auto min-h-[38px] px-2.5 rounded-lg border border-border-strong bg-surface text-xs font-semibold text-ink focus:border-accent focus:outline-none cursor-pointer"
                        >
                          <option value="">—</option>
                          <option value="before_meal">{t.medicineMealTimings.before_meal}</option>
                          <option value="after_meal">{t.medicineMealTimings.after_meal}</option>
                          <option value="with_meal">{t.medicineMealTimings.with_meal}</option>
                          <option value="empty_stomach">
                            {t.medicineMealTimings.empty_stomach}
                          </option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveMedTime(tm)}
                          aria-label={t.delete}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Custom Time Builder */}
            <div className="p-3.5 rounded-2xl bg-canvas/70 border border-border-hairline space-y-3">
              <span className="block text-sm font-semibold text-ink">
                {t.medicineCustomTimeLabel}
              </span>

              {/* Time of Day (Morning / Noon / Afternoon / Evening / Night) */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-ink-muted">
                  {t.medicineDayPartLabel}
                </span>
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label={t.medicineDayPartLabel}
                >
                  {DAY_PARTS.map((part) => {
                    const active = draftDayPart === part;
                    return (
                      <button
                        key={part}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectDayPart(part)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-surface border-border-strong text-ink hover:bg-surface-subtle'
                        }`}
                      >
                        {t.medicineDayParts[part]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_auto] gap-2.5 items-end">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">{t.timeHourLabel}</span>
                  <select
                    value={draftHour}
                    onChange={(e) => setDraftHour(Number(e.target.value))}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-border-strong bg-surface text-base font-semibold text-ink tabular-nums focus:border-accent focus:outline-none cursor-pointer"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                      <option key={h} value={h}>
                        {localizeDigits(String(h).padStart(2, '0'), lang)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">{t.timeMinuteLabel}</span>
                  <select
                    value={draftMinute}
                    onChange={(e) => setDraftMinute(Number(e.target.value))}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-border-strong bg-surface text-base font-semibold text-ink tabular-nums focus:border-accent focus:outline-none cursor-pointer"
                  >
                    {Array.from({ length: 60 }, (_, m) => m).map((m) => (
                      <option key={m} value={m}>
                        {localizeDigits(String(m).padStart(2, '0'), lang)}
                      </option>
                    ))}
                  </select>
                </label>

                <div
                  className="col-span-2 sm:col-span-1 grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface border border-border-strong min-h-[48px]"
                  role="group"
                  aria-label="AM or PM"
                >
                  {(['AM', 'PM'] as const).map((period) => {
                    const active = draftMeridiem === period;
                    return (
                      <button
                        key={period}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraftMeridiem(period)}
                        className={`min-h-[38px] px-3.5 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent text-accent-ink'
                            : 'text-ink-secondary hover:bg-surface-subtle'
                        }`}
                      >
                        {period}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddMedTime}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl bg-accent-soft text-accent font-semibold text-base hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {t.medicineAddTimeBtn} ·{' '}
                  {formatTime12h(
                    to24hTime(draftHour, draftMinute, draftMeridiem),
                    lang,
                    draftDayPart
                  )}
                </span>
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-surface-subtle border border-border-hairline cursor-pointer">
            <span className="text-base font-medium text-ink">{t.medicineAlarmToggle}</span>
            <input
              type="checkbox"
              checked={medForm.alarmEnabled}
              onChange={(e) => setMedForm((p) => ({ ...p, alarmEnabled: e.target.checked }))}
              className="w-5 h-5 accent-done cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.medicineSmsPhoneLabel}</span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              placeholder={t.medicineSmsPhonePlaceholder}
              value={medForm.reminderPhone}
              onChange={(e) =>
                setMedForm((p) => ({ ...p, reminderPhone: sanitizePhoneInput(e.target.value) }))
              }
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink tabular-nums focus:border-accent focus:outline-none"
            />
          </label>

          <div className="space-y-2">
            <span className="text-base font-semibold text-ink">{t.medicineUploadPhotoLabel}</span>
            <input
              ref={medFileInputRef}
              type="file"
              accept="image/*,application/pdf,.pdf"
              onChange={handleMedFilePicked}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => medFileInputRef.current?.click()}
              className="w-full min-h-[52px] px-4 rounded-xl border-2 border-dashed border-border-strong bg-surface-subtle text-ink font-semibold text-base flex items-center justify-center gap-2 hover:border-accent hover:text-accent transition-colors cursor-pointer"
            >
              <Upload className="w-5 h-5" aria-hidden="true" />
              <span>{medForm.dataUrl ? t.changeFileBtn : t.chooseFileBtn}</span>
            </button>

            {medForm.dataUrl && (
              <div className="pt-1 flex items-center gap-3">
                {medForm.mimeType.startsWith('image/') ? (
                  <img
                    src={medForm.dataUrl}
                    alt={medForm.fileName}
                    className="w-16 h-16 rounded-xl object-cover border border-border-hairline bg-white shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-done-soft text-done flex items-center justify-center shrink-0">
                    <FileText className="w-6 h-6" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink-secondary truncate">{medForm.fileName}</p>
                  <button
                    type="button"
                    onClick={() =>
                      setMedForm((p) => ({ ...p, dataUrl: '', mimeType: '', fileName: '' }))
                    }
                    className="text-sm font-semibold text-danger hover:underline cursor-pointer mt-0.5"
                  >
                    {t.medicineRemoveFile}
                  </button>
                </div>
              </div>
            )}
          </div>

          <p className="text-xs text-ink-muted leading-relaxed">{t.medicineOfflineNote}</p>

          {medError && (
            <p role="alert" className="text-base font-medium text-danger">
              {medError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => setMedModalOpen(false)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
