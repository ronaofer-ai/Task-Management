import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@taskflow/ui';

/** Small window (prototype `mWrap`). Radix keeps focus inside and closes on Escape. */
export function Modal({ icon, title, sub, children, footer, onClose, wide }: {
  icon: IconName;
  title: string;
  sub?: string;
  children?: ReactNode;
  footer: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const { t } = useTranslation();
  // Opened from state, without a Dialog.Trigger, so the element to return focus to is kept here.
  const [opener] = useState(() => document.activeElement);
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <div className="modal">
          <Dialog.Overlay className="back" />
          <Dialog.Content
            className={`mbox ${wide ? 'w' : ''}`}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (opener instanceof HTMLElement) opener.focus();
            }}
            {...(sub ? {} : { 'aria-describedby': undefined })}
          >
            <div className="mh">
              <span className="mi"><Icon name={icon} size="l" /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Dialog.Title>{title}</Dialog.Title>
                {sub ? <Dialog.Description>{sub}</Dialog.Description> : null}
              </div>
              <Dialog.Close className="btn sm icon ghost" aria-label={t('common.close')}>
                <Icon name="x" size="s" />
              </Dialog.Close>
            </div>
            {children ? <div className="mb">{children}</div> : <div style={{ height: 16 }} />}
            <div className="mf">
              <Dialog.Close className="btn">{t('common.cancel')}</Dialog.Close>
              {footer}
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
