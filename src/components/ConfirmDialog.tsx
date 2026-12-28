import React, { useEffect } from 'react';
import { IconTrash } from './Icons';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'danger' | 'accent';
  onConfirm: () => void;
  onCancel: () => void;
}

/** Smooth, theme-aware in-app confirmation modal replacing native browser confirm/alert dialogs. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      } else if (e.key === 'Enter') {
        e.stopPropagation();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onCancel, onConfirm]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop confirm-backdrop"
      onClick={(e) => {
        e.stopPropagation();
        onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
    >
      <div className="confirm-card" onClick={(e) => e.stopPropagation()}>
        <div className={`confirm-icon ${tone}`}>
          <IconTrash size={20} />
        </div>
        <h3 className="confirm-title">{title}</h3>
        <p className="confirm-desc muted">{description}</p>
        <div className="confirm-actions">
          <button type="button" className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'confirm-btn-danger' : 'primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
