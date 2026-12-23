import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { REASON_MAX, type Task } from '@taskflow/contracts';
import { FieldError } from '../../components/FieldError';
import { Modal } from '../../components/Modal';
import { formatDate } from '../../lib/dates';

/** Every new due date needs a reason, counts as a deferral and is logged. */
export function DueDateDialog({ task, onSave, onClose }: { task: Task; onSave: (dueDate: string, reason: string) => void; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [dueDate, setDueDate] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ date: string | null; reason: string | null }>({ date: null, reason: null });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = {
      date: !dueDate || dueDate === task.dueDate ? t('tasks.errors.newDueRequired') : dueDate < task.startDate ? t('tasks.errors.DATES_ORDER') : null,
      reason: reason.trim() ? null : t('tasks.errors.reasonRequired'),
    };
    setErrors(found);
    if (found.date || found.reason) return;
    onSave(dueDate, reason.trim());
    onClose();
  };
  return (
    <Modal
      icon="cal"
      title={t('tasks.changeDue')}
      sub={t('tasks.dueModalSub')}
      onClose={onClose}
      footer={<button type="submit" form="due-form" className="btn primary">{t('tasks.updateDue')}</button>}
    >
      <form id="due-form" onSubmit={submit} noValidate>
        <div className="qbox"><small><bdi>{task.key}</bdi></small>{task.title}</div>
        <div className="field">
          <span className="lb">{t('tasks.currentDue')}</span>
          <b>{formatDate(task.dueDate, i18n.language)}</b>
        </div>
        <div className="field">
          <label className="lb" htmlFor="due-new">{t('tasks.newDue')} <span className="req" aria-hidden="true">*</span></label>
          <input id="due-new" type="date" className={`inp ${errors.date ? 'bad' : ''}`} value={dueDate} min={task.startDate} required aria-invalid={!!errors.date} aria-describedby={errors.date ? 'due-new-err' : undefined} onChange={(e) => setDueDate(e.target.value)} />
          <FieldError id="due-new-err">{errors.date}</FieldError>
        </div>
        <div className="field">
          <label className="lb" htmlFor="due-reason">{t('tasks.reason')} <span className="req" aria-hidden="true">*</span></label>
          <textarea id="due-reason" className={`inp ${errors.reason ? 'bad' : ''}`} value={reason} maxLength={REASON_MAX} required aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'due-reason-err' : undefined} onChange={(e) => setReason(e.target.value)} />
          <FieldError id="due-reason-err">{errors.reason}</FieldError>
        </div>
      </form>
    </Modal>
  );
}
