import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { alertPointSchema, type AlertPoint } from '@taskflow/contracts';
import { ALERT_LIMITS, ALERT_TYPES } from '@taskflow/domain';
import { FieldError } from '../../components/FieldError';

type AlertType = AlertPoint['type'];

/**
 * TSK-3: the project's default, a percent of the task's time, or working hours before the due date.
 * `onChange` gets only complete values; a new type starts from a usual one.
 */
export function AlertField({ id, value, projectPct, onChange }: { id: string; value: AlertPoint | null; projectPct: number; onChange: (value: AlertPoint | null) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const setType = (type: AlertType | '') => {
    setDraft(null);
    setBad(false);
    onChange(type === '' ? null : { type, value: type === 'pct' ? projectPct : 24 });
  };
  const commit = () => {
    if (draft === null || !value) return;
    const parsed = alertPointSchema.safeParse({ type: value.type, value: Number(draft) });
    setBad(!parsed.success);
    if (!parsed.success) return;
    setDraft(null);
    if (parsed.data.value !== value.value) onChange(parsed.data);
  };
  return (
    <div>
      <div className="row-flex">
        <select id={id} className="inp sm" style={{ width: 'auto' }} value={value?.type ?? ''} onChange={(e) => setType(e.target.value as AlertType | '')}>
          <option value="">{t('tasks.alertDefault', { n: projectPct })}</option>
          {ALERT_TYPES.map((type) => <option key={type} value={type}>{t(`tasks.alertTypes.${type}`)}</option>)}
        </select>
        {value ? (
          <input
            type="number"
            className={`inp sm ${bad ? 'bad' : ''}`}
            style={{ width: 84 }}
            min={ALERT_LIMITS[value.type].min}
            max={ALERT_LIMITS[value.type].max}
            value={draft ?? value.value}
            aria-label={t(`tasks.alertTypes.${value.type}`)}
            aria-invalid={bad}
            aria-describedby={bad ? `${id}-err` : undefined}
            data-dirty={draft !== null ? '' : undefined}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') { setDraft(null); setBad(false); }
            }}
          />
        ) : null}
      </div>
      <FieldError id={`${id}-err`}>{bad && value ? t(`tasks.alertRanges.${value.type}`) : null}</FieldError>
    </div>
  );
}
