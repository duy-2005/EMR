import React, { useEffect, useId, useRef } from 'react';
import { Icon } from './Icons';

interface ModalDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  closedBy?: 'any' | 'closerequest' | 'none';
  width?: string;
}

/**
 * Native <dialog> wrapper following Modern Web Guidance:
 * - No role="dialog" or aria-modal (native showModal provides them)
 * - Uses closedby="any" with pointerdown/pointerup fallback when unsupported
 * - Relies on CSS overscroll-behavior: contain on dialog:modal & ::backdrop
 */
export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  title,
  onClose,
  children,
  closedBy = 'any',
  width,
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.scrollTop = 0;
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    const handleCancel = (e: Event) => {
      if (closedBy === 'none') {
        e.preventDefault();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback light dismiss for browsers without closedBy (e.g. Safari)
    const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (closedBy === 'any' && pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    if (!supportsClosedBy && closedBy === 'any') {
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [closedBy, onClose]);

  return (
    <dialog
      ref={ref}
      className="emr-dialog"
      aria-labelledby={titleId}
      style={width ? { width } : undefined}
      {...({ closedby: closedBy } as Record<string, string>)}
    >
      {open && (
        <div className="pad stack">
          <div className="between">
            <h1 id={titleId} style={{ fontSize: 19 }}>
              {title}
            </h1>
            {closedBy !== 'none' && (
              <button
                type="button"
                className="link"
                aria-label="Đóng hộp thoại"
                onClick={() => ref.current?.close()}
              >
                <Icon id={19} size={18} />
              </button>
            )}
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
};
