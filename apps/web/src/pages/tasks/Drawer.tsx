import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';

/**
 * The side drawer (screen 8). Radix keeps focus inside and closes on Escape. Escape in a field with an unsaved
 * change (`data-dirty`) only undoes the change, and closing leaves the open field first, which saves it.
 */
export function Drawer({ onClose, keepOpenOnOutsideClick, children }: { onClose: () => void; keepOpenOnOutsideClick?: boolean; children: ReactNode }) {
  const [opener] = useState(() => document.activeElement);
  const close = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    onClose();
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content
          className="drawer"
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => {
            if (document.activeElement?.hasAttribute('data-dirty')) e.preventDefault();
          }}
          onInteractOutside={(e) => {
            // A toast above the drawer is not "outside".
            if (keepOpenOnOutsideClick || (e.target instanceof Element && e.target.closest('.toasts'))) e.preventDefault();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
          }}
        >
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
