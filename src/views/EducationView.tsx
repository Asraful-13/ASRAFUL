import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  EducationDocType,
  EducationDocument,
  EducationLevel,
  EducationRecord,
  Language,
} from '../types/models';
import { getStrings } from '../i18n/translations';
import {
  downloadDataUrl,
  localizeDigits,
  readMedicalDocumentFile,
} from '../utils/format';
import { createId } from '../db/localDb';
import { COURSE_OPTIONS_BY_LEVEL, EDU_LEVELS } from '../utils/educationCourses';
import { SearchBar } from '../components/SearchBar';
import { ModalSheet } from '../components/ModalSheet';

interface EducationViewProps {
  lang: Language;
  records: EducationRecord[];
  onSaveRecord: (
    record: Omit<EducationRecord, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: string;
    }
  ) => Promise<void>;
  onDeleteRequest: (record: EducationRecord) => void;
  onDeleteDocRequest: (record: EducationRecord, doc: EducationDocument) => void;
}

const EDU_DOC_TYPES: EducationDocType[] = [
  'certificate',
  'marksheet',
  'admit_id',
  'other',
];

export const EducationView: React.FC<EducationViewProps> = ({
  lang,
  records,
  onSaveRecord,
  onDeleteRequest,
  onDeleteDocRequest,
}) => {
  const t = getStrings(lang);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EducationRecord | null>(null);
  const [form, setForm] = useState({
    level: 'hsc' as EducationLevel,
    degreeTitle: '',
    institution: '',
    board: '',
    subject: '',
    passingYear: '',
    result: '',
    rollNumber: '',
    registrationNumber: '',
    notes: '',
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Document upload modal state
  const [uploadTarget, setUploadTarget] = useState<EducationRecord | null>(null);
  const [docForm, setDocForm] = useState({
    type: 'certificate' as EducationDocType,
    title: '',
    fileName: '',
    mimeType: '',
    dataUrl: '',
  });
  const [docError, setDocError] = useState('');
  const [previewDoc, setPreviewDoc] = useState<EducationDocument | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const query = search.trim().toLowerCase();
  const visibleRecords = useMemo(() => {
    if (!query) return records;
    return records.filter((r) => {
      const levelLabel = t.educationLevels[r.level].toLowerCase();
      return (
        levelLabel.includes(query) ||
        r.degreeTitle.toLowerCase().includes(query) ||
        r.institution.toLowerCase().includes(query) ||
        r.board.toLowerCase().includes(query) ||
        r.subject.toLowerCase().includes(query) ||
        r.passingYear.toLowerCase().includes(query) ||
        r.result.toLowerCase().includes(query) ||
        r.rollNumber.toLowerCase().includes(query) ||
        r.registrationNumber.toLowerCase().includes(query) ||
        r.notes.toLowerCase().includes(query) ||
        (r.documents ?? []).some((d) => d.title.toLowerCase().includes(query))
      );
    });
  }, [records, query, t.educationLevels]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      level: 'ssc',
      degreeTitle: '',
      institution: '',
      board: '',
      subject: '',
      passingYear: '',
      result: '',
      rollNumber: '',
      registrationNumber: '',
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (rec: EducationRecord) => {
    setEditing(rec);
    setForm({
      level: rec.level,
      degreeTitle: rec.degreeTitle,
      institution: rec.institution,
      board: rec.board,
      subject: rec.subject,
      passingYear: rec.passingYear,
      result: rec.result,
      rollNumber: rec.rollNumber,
      registrationNumber: rec.registrationNumber,
      notes: rec.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.degreeTitle.trim() || t.educationLevels[form.level];
    if (!form.institution.trim() && !form.degreeTitle.trim()) {
      setFormError(t.requiredField);
      return;
    }
    setSaving(true);
    try {
      await onSaveRecord({
        id: editing?.id,
        createdAt: editing?.createdAt,
        level: form.level,
        degreeTitle: title,
        institution: form.institution.trim(),
        board: form.board.trim(),
        subject: form.subject.trim(),
        passingYear: form.passingYear.trim(),
        result: form.result.trim(),
        rollNumber: form.rollNumber.trim(),
        registrationNumber: form.registrationNumber.trim(),
        notes: form.notes.trim(),
        documents: editing?.documents ?? [],
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openUploadModal = (rec: EducationRecord) => {
    setUploadTarget(rec);
    setDocForm({
      type: 'certificate',
      title: '',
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

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget) return;
    if (!docForm.dataUrl) {
      setDocError(t.docFileRequired);
      return;
    }
    setSaving(true);
    try {
      const newDoc: EducationDocument = {
        id: createId('edudoc'),
        type: docForm.type,
        title: docForm.title.trim() || t.educationDocTypes[docForm.type],
        fileName: docForm.fileName,
        mimeType: docForm.mimeType,
        dataUrl: docForm.dataUrl,
        createdAt: new Date().toISOString(),
      };
      await onSaveRecord({
        ...uploadTarget,
        documents: [newDoc, ...(uploadTarget.documents ?? [])],
      });
      setUploadTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t.educationTitle}</h1>
          <p className="mt-1 text-base text-ink-secondary tabular-nums">
            {localizeDigits(t.educationCount(records.length), lang)}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>{t.addEducation}</span>
        </button>
      </div>

      {records.length > 0 && (
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={t.searchEducation}
          clearLabel={t.clearSearch}
        />
      )}

      {visibleRecords.length === 0 ? (
        <div className="p-10 rounded-2xl bg-surface border border-border-hairline text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-accent-soft text-accent flex items-center justify-center">
            <GraduationCap className="w-7 h-7" aria-hidden="true" />
          </div>
          <p className="text-lg text-ink-secondary max-w-md mx-auto leading-relaxed">
            {query ? t.noResults : t.noEducationRecords}
          </p>
          {!query && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>{t.addEducation}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleRecords.map((rec) => {
            const topMeta = [
              t.educationLevels[rec.level],
              rec.passingYear ? localizeDigits(rec.passingYear, lang) : null,
              rec.result ? localizeDigits(rec.result, lang) : null,
            ]
              .filter(Boolean)
              .join(' · ');

            const schoolMeta = [rec.board || null, rec.subject || null]
              .filter(Boolean)
              .join(' · ');

            const docs = rec.documents ?? [];

            return (
              <article
                key={rec.id}
                className="p-5 sm:p-6 rounded-2xl bg-surface border border-border-hairline space-y-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-12 h-12 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
                      <GraduationCap className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold text-accent tabular-nums">
                        {topMeta}
                      </p>
                      <h2 className="text-2xl font-bold text-ink leading-snug">
                        {rec.degreeTitle || t.educationLevels[rec.level]}
                      </h2>
                      {rec.institution && (
                        <p className="text-lg text-ink-secondary">{rec.institution}</p>
                      )}
                      {schoolMeta && (
                        <p className="text-base text-ink-muted">{schoolMeta}</p>
                      )}
                    </div>
                  </div>
                </div>

                {(rec.rollNumber || rec.registrationNumber) && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-border-hairline">
                    {rec.rollNumber && (
                      <div>
                        <dt className="text-sm font-medium text-ink-muted">{t.eduRollLabel}</dt>
                        <dd className="text-base font-semibold text-ink font-mono tabular-nums mt-0.5">
                          {localizeDigits(rec.rollNumber, lang)}
                        </dd>
                      </div>
                    )}
                    {rec.registrationNumber && (
                      <div>
                        <dt className="text-sm font-medium text-ink-muted">{t.eduRegLabel}</dt>
                        <dd className="text-base font-semibold text-ink font-mono tabular-nums mt-0.5">
                          {localizeDigits(rec.registrationNumber, lang)}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}

                {rec.notes && (
                  <p className="text-base text-ink-secondary leading-relaxed whitespace-pre-wrap">
                    {rec.notes}
                  </p>
                )}

                {/* Certificates & Marksheets */}
                <div className="pt-4 border-t border-border-hairline space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-bold text-ink">
                      {t.eduDocumentsTitle} ({localizeDigits(docs.length, lang)})
                    </h3>
                    <button
                      type="button"
                      onClick={() => openUploadModal(rec)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-accent-soft text-accent font-semibold text-sm hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>{t.eduUploadDoc}</span>
                    </button>
                  </div>

                  {docs.length === 0 ? (
                    <p className="text-sm text-ink-muted">{t.eduNoDocuments}</p>
                  ) : (
                    <div className="space-y-2.5">
                      {docs.map((doc) => {
                        const isImage = doc.mimeType.startsWith('image/');
                        return (
                          <div
                            key={doc.id}
                            className="p-3 rounded-xl bg-canvas/70 border border-border-hairline flex flex-col sm:flex-row sm:items-center gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              {isImage ? (
                                <img
                                  src={doc.dataUrl}
                                  alt={doc.title}
                                  className="w-12 h-12 rounded-lg object-cover border border-border-hairline bg-white shrink-0"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-lg bg-accent-soft text-accent flex flex-col items-center justify-center shrink-0">
                                  <FileText className="w-5 h-5" aria-hidden="true" />
                                  <span className="text-[10px] font-bold">PDF</span>
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-base font-semibold text-ink truncate">
                                  {doc.title}
                                </p>
                                <p className="text-sm text-ink-muted truncate">
                                  {t.educationDocTypes[doc.type]}
                                  {doc.fileName ? ` · ${doc.fileName}` : ''}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(doc)}
                                className="inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-lg bg-surface border border-border-strong text-ink font-semibold text-sm hover:bg-surface-subtle cursor-pointer"
                              >
                                <Eye className="w-4 h-4" aria-hidden="true" />
                                <span>{t.viewFile}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadDataUrl(
                                    doc.dataUrl,
                                    doc.fileName || `${doc.title}.${isImage ? 'jpg' : 'pdf'}`
                                  )
                                }
                                aria-label={t.downloadFile}
                                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-lg bg-surface border border-border-strong text-ink hover:bg-surface-subtle cursor-pointer"
                              >
                                <Download className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteDocRequest(rec, doc)}
                                aria-label={t.delete}
                                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-lg text-danger hover:bg-danger-soft cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Record Edit / Delete */}
                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border-hairline">
                  <button
                    type="button"
                    onClick={() => openEdit(rec)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-surface-subtle text-ink font-semibold text-base hover:bg-border-hairline transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(rec)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-danger font-semibold text-base hover:bg-danger-soft transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>{t.delete}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Education Modal */}
      <ModalSheet
        open={modalOpen}
        title={editing ? t.editEducation : t.addEducation}
        onClose={() => setModalOpen(false)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.eduLevelLabel}</span>
              <select
                value={form.level}
                onChange={(e) => setForm((p) => ({ ...p, level: e.target.value as EducationLevel }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              >
                {EDU_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {t.educationLevels[lvl]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.eduPassingYearLabel}</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder={t.eduPassingYearPlaceholder}
                value={form.passingYear}
                onChange={(e) => setForm((p) => ({ ...p, passingYear: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink tabular-nums focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          {COURSE_OPTIONS_BY_LEVEL[form.level].length > 0 && (
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.eduSelectCourseLabel}</span>
              <select
                value={
                  COURSE_OPTIONS_BY_LEVEL[form.level].includes(form.degreeTitle)
                    ? form.degreeTitle
                    : ''
                }
                onChange={(e) => {
                  const chosen = e.target.value;
                  if (chosen) {
                    setForm((p) => ({ ...p, degreeTitle: chosen }));
                  }
                }}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              >
                <option value="">{t.eduSelectCoursePlaceholder}</option>
                {COURSE_OPTIONS_BY_LEVEL[form.level].map((course) => (
                  <option key={course} value={course}>
                    {course}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.eduDegreeTitleLabel} *</span>
            <input
              type="text"
              placeholder={t.eduDegreeTitlePlaceholder}
              value={form.degreeTitle}
              onChange={(e) => setForm((p) => ({ ...p, degreeTitle: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.eduInstitutionLabel} *</span>
            <input
              type="text"
              placeholder={t.eduInstitutionPlaceholder}
              value={form.institution}
              onChange={(e) => setForm((p) => ({ ...p, institution: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.eduBoardLabel}</span>
              <input
                type="text"
                placeholder={t.eduBoardPlaceholder}
                value={form.board}
                onChange={(e) => setForm((p) => ({ ...p, board: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.eduSubjectLabel}</span>
              <input
                type="text"
                placeholder={t.eduSubjectPlaceholder}
                value={form.subject}
                onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.eduResultLabel}</span>
            <input
              type="text"
              placeholder={t.eduResultPlaceholder}
              value={form.result}
              onChange={(e) => setForm((p) => ({ ...p, result: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink tabular-nums focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.eduRollLabel}</span>
              <input
                type="text"
                value={form.rollNumber}
                onChange={(e) => setForm((p) => ({ ...p, rollNumber: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface font-mono text-base text-ink tabular-nums focus:border-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-base font-semibold text-ink">{t.eduRegLabel}</span>
              <input
                type="text"
                value={form.registrationNumber}
                onChange={(e) => setForm((p) => ({ ...p, registrationNumber: e.target.value }))}
                className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface font-mono text-base text-ink tabular-nums focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.notesLabel}</span>
            <textarea
              rows={3}
              placeholder={t.eduNotesPlaceholder}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full p-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none resize-y"
            />
          </label>

          {formError && (
            <p role="alert" className="text-base font-medium text-danger">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Upload Certificate / Marksheet Modal */}
      <ModalSheet
        open={!!uploadTarget}
        title={t.eduUploadDoc}
        onClose={() => setUploadTarget(null)}
        closeLabel={t.close}
      >
        <form onSubmit={handleSaveDoc} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-base font-semibold text-ink">{t.eduDocTypeLabel}</span>
            <select
              value={docForm.type}
              onChange={(e) =>
                setDocForm((p) => ({ ...p, type: e.target.value as EducationDocType }))
              }
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
            >
              {EDU_DOC_TYPES.map((dt) => (
                <option key={dt} value={dt}>
                  {t.educationDocTypes[dt]}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-2">
            <span className="text-base font-semibold text-ink">{t.docFileLabel} *</span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf,.pdf"
              onChange={handleFilePicked}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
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
              placeholder={t.educationDocTypes[docForm.type]}
              value={docForm.title}
              onChange={(e) => setDocForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full min-h-[50px] px-4 rounded-xl border border-border-strong bg-surface text-base text-ink focus:border-accent focus:outline-none"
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
              onClick={() => setUploadTarget(null)}
              className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-5 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover cursor-pointer disabled:opacity-60"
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
            <p className="text-sm text-ink-muted">
              {t.educationDocTypes[previewDoc.type]}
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
            <button
              type="button"
              onClick={() =>
                downloadDataUrl(
                  previewDoc.dataUrl,
                  previewDoc.fileName ||
                    `${previewDoc.title}.${previewDoc.mimeType.startsWith('image/') ? 'jpg' : 'pdf'}`
                )
              }
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-ink font-semibold text-base hover:bg-accent-hover cursor-pointer"
            >
              <Download className="w-5 h-5" aria-hidden="true" />
              <span>{t.downloadFile}</span>
            </button>
          </div>
        )}
      </ModalSheet>
    </div>
  );
};
