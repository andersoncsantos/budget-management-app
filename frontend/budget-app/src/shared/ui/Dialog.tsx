import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface DialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly maxWidthClass?: string;
  readonly closeOnBackdropClick?: boolean;
}

function isPointerOutside(e: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  );
}

/**
 * Accessible native `<dialog>` modal primitive using `showModal()`, top-layer rendering,
 * browser-managed focus containment/restoration, `Esc` handling, and `overscroll-behavior: contain` (§6.1, §9).
 */
export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
  closeOnBackdropClick = true,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Progressive enhancement fallback for light dismiss where `closedby` is unsupported
  useEffect(() => {
    if (!isOpen || !closeOnBackdropClick) return;
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isPointerOutside(e, dialog);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isPointerOutside(e, dialog)) {
        onClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isOpen, closeOnBackdropClick, onClose]);

  if (!isOpen) return null;

  const closedByProp = {
    closedby: closeOnBackdropClick ? 'any' : 'closerequest',
  } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      {...closedByProp}
      className={`modern-dialog bg-bg-modal text-text-primary w-full ${maxWidthClass} m-auto p-0 rounded-2xl shadow-xl border border-border-default flex-col max-h-[90dvh] overflow-hidden focus:outline-none`}
    >
      <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-border-default">
        <div>
          <h1 id={titleId} className="text-lg font-bold text-text-primary">
            {title}
          </h1>
          {description && (
            <p id={descriptionId} className="text-xs text-text-muted mt-0.5">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="min-w-8 min-h-8 p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

      {footer && (
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border-default bg-bg-elevated/40">
          {footer}
        </div>
      )}
    </dialog>
  );
}
