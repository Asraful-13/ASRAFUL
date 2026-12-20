import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ModalSheet } from './ModalSheet';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  return (
    <ModalSheet open={open} title={title} onClose={onCancel} closeLabel={cancelLabel}>
      <div className="space-y-6">
        <div className="flex items-start gap-3.5">
          {danger && (
            <div className="w-11 h-11 rounded-xl bg-danger-soft text-danger flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
          )}
          <p className="text-base text-ink-secondary leading-relaxed pt-1">{description}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[50px] px-5 rounded-xl border border-border-strong bg-surface text-ink font-semibold text-base hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[50px] px-5 rounded-xl font-semibold text-base transition-colors cursor-pointer ${
              danger
                ? 'bg-danger text-white hover:bg-danger/90'
                : 'bg-accent text-accent-ink hover:bg-accent-hover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </ModalSheet>
  );
};
