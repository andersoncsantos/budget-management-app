import { useEffect, useRef } from 'react';
import { ModalHeader } from './transactions/ModalHeader';
import { TransactionForm } from './TransactionForm';
import './AddTransactionModal.css';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AddTransactionModal = ({ isOpen, onClose }: AddTransactionModalProps) => {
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

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => { pressedOutside = isOutside(e); };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) onClose();
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const closedByProp = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="modal-title"
      aria-describedby="modal-subtitle"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      {...closedByProp}
      className="modern-dialog add-transaction-modal m-auto p-0 w-full sm:max-w-[680px] bg-bg-modal text-text-primary sm:rounded-2xl rounded-none shadow-2xl border border-border-default overflow-hidden flex-col max-h-[100dvh] sm:max-h-[92dvh] focus:outline-none"
    >
      <ModalHeader
        title="Adicionar Transação"
        subtitle="Registre uma nova despesa ou receita."
        onClose={onClose}
      />

      <TransactionForm
        key={isOpen ? 'open' : 'closed'}
        onClose={onClose}
        onSuccess={() => {
          window.setTimeout(onClose, 700);
        }}
      />
    </dialog>
  );
};

export default AddTransactionModal;
