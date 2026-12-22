import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { OrgSettings } from '@taskflow/contracts';
import { israeliHolidays, mergeHolidays, TIMEZONES } from '@taskflow/domain';
import { EmptyState, Icon } from '@taskflow/ui';
import { AdminOnly } from '../components/AdminOnly';
import { FieldError } from '../components/FieldError';
import { useOrgSettings, useSaveOrgSettings } from '../lib/admin';
import { formatDate, formatWeekday } from '../lib/dates';
import { useToast } from '../lib/toast';
import { useErrorText } from '../lib/useErrorText';

/** 2023-01-01 was a Sunday, so day n of that month is weekday n - 1. */
const weekdayDate = (day: number) => `2023-01-0${day + 1}`;
const HEBREW_DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

function HolidaysCard({ holidays, onChange }: { holidays: OrgSettings['holidays']; onChange: (next: OrgSettings['holidays']) => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toLocaleDateString('en-CA');

  const load = () => {
    const year = new Date().getFullYear();
    const next = mergeHolidays(holidays, [...israeliHolidays(year), ...israeliHolidays(year + 1)]);
    const added = next.length - holidays.length;
    if (added) onChange(next);
    toast(added ? t('org.holidaysAdded', { n: added }) : t('org.holidaysExist'), 'info');
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!date || !name.trim()) return setError(t('org.errors.holidayRequired'));
    if (holidays.some((h) => h.date === date)) return setError(t('org.errors.holidayExists'));
    onChange(mergeHolidays(holidays, [{ date, nameHe: name.trim(), nameEn: name.trim() }]));
    setDate('');
    setName('');
    setError(null);
  };

  return (
    <section className="card" aria-label={t('org.holidays')}>
      <div className="card-h">
        <h2><Icon name="cal" size="s" />{t('org.holidays')}</h2>
        <span className="count">{holidays.length}</span>
        <span className="spacer" />
        <button type="button" className="btn sm" onClick={load}><Icon name="refresh" size="s" />{t('org.loadHolidays')}</button>
      </div>
      <div className="tbl-wrap" style={{ maxHeight: 330, overflow: 'auto' }}>
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">{t('org.date')}</th>
              <th scope="col">{t('org.day')}</th>
              <th scope="col">{t('org.holidayName')}</th>
              <th scope="col"><span className="sr">{t('admin.colActions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {holidays.map((h) => {
              const label = i18n.language === 'he' ? h.nameHe : h.nameEn;
              return (
                <tr key={h.date} className={h.date < today ? 'dim' : ''}>
                  <td>{formatDate(h.date, i18n.language)}</td>
                  <td className="muted">{formatWeekday(h.date, i18n.language)}</td>
                  <td>{label}</td>
                  <td style={{ textAlign: 'end' }}>
                    <button
                      type="button" className="btn sm icon ghost" aria-label={t('org.remove', { name: label, date: formatDate(h.date, i18n.language) })}
                      onClick={() => onChange(holidays.filter((x) => x.date !== h.date))}
                    >
                      <Icon name="x" size="s" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {holidays.length === 0 ? <tr><td colSpan={4}><EmptyState icon="cal" title={t('org.noHolidays')} /></td></tr> : null}
          </tbody>
        </table>
      </div>
      <form className="card-b" style={{ borderTop: '1px solid var(--border-2)' }} onSubmit={add} noValidate>
        <div className="row-flex">
          <input className="inp" type="date" style={{ width: 180 }} value={date} aria-label={t('org.holidayDate')} aria-invalid={!!error} aria-describedby={error ? 'hol-err' : undefined} onChange={(e) => setDate(e.target.value)} />
          <input className="inp" style={{ flex: 1, minWidth: 160 }} value={name} maxLength={120} placeholder={t('org.holidayPlaceholder')} aria-label={t('org.holidayPlaceholder')} aria-invalid={!!error} aria-describedby={error ? 'hol-err' : undefined} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn"><Icon name="plus" size="s" />{t('org.add')}</button>
        </div>
        <FieldError id="hol-err">{error}</FieldError>
      </form>
    </section>
  );
}

/** Edits a draft; everything is saved together with one button, as in the prototype. */
function OrgForm({ saved }: { saved: OrgSettings }) {
  const { t, i18n } = useTranslation();
  const save = useSaveOrgSettings();
  const toast = useToast();
  const errorText = useErrorText();
  const [draft, setDraft] = useState(saved);
  const set = (change: Partial<OrgSettings>) => setDraft((d) => ({ ...d, ...change }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const nameError = draft.name.trim() ? null : t('org.errors.nameRequired');
  const daysError = draft.workDays.length ? null : t('org.errors.dayRequired');
  const hoursError = draft.workHours.start && draft.workHours.start < draft.workHours.end ? null : t('org.errors.hoursInvalid');
  const invalid = !!(nameError || daysError || hoursError);

  const toggleDay = (day: number) =>
    set({ workDays: draft.workDays.includes(day) ? draft.workDays.filter((d) => d !== day) : [...draft.workDays, day].sort((a, b) => a - b) });
  const submit = () =>
    save.mutate({ ...draft, name: draft.name.trim() }, { onSuccess: () => toast(t('org.saved')), onError: (e) => toast(errorText(e), 'error') });

  return (
    <div className="page" style={{ maxWidth: 1000 }}>
      <div className="page-h">
        <div>
          <div className="crumbs">{t('shell.administration')}</div>
          <h1>{t('shell.orgSettings')}</h1>
          <p>{t('org.subtitle')}</p>
        </div>
        <span className="spacer" />
        <span role="status">{dirty ? <span className="chip warn">{t('org.unsaved')}</span> : null}</span>
        {dirty ? <button type="button" className="btn" onClick={() => setDraft(saved)}>{t('common.cancel')}</button> : null}
        <button type="button" className="btn primary" disabled={!dirty || invalid || save.isPending} onClick={submit}>
          <Icon name="check" size="s" />
          {t('common.save')}
        </button>
      </div>
      <div className="stack">
        <section className="card" aria-label={t('org.details')}>
          <div className="card-h"><h2><Icon name="building" size="s" />{t('org.details')}</h2></div>
          <div className="card-b">
            <div className="form-grid">
              <div className="field">
                <label className="lb" htmlFor="og-name">{t('org.name')}</label>
                <input id="og-name" className={`inp ${nameError ? 'bad' : ''}`} value={draft.name} maxLength={120} aria-invalid={!!nameError} aria-describedby={nameError ? 'og-name-err' : undefined} onChange={(e) => set({ name: e.target.value })} />
                <FieldError id="og-name-err">{nameError}</FieldError>
              </div>
              <div className="field">
                <label className="lb" htmlFor="og-tz">{t('org.timezone')}</label>
                <select id="og-tz" className="inp" value={draft.timezone} onChange={(e) => set({ timezone: e.target.value as OrgSettings['timezone'] })}>
                  {TIMEZONES.map((z) => <option key={z}>{z}</option>)}
                </select>
              </div>
            </div>
          </div>
        </section>
        <section className="card" aria-label={t('org.workTime')}>
          <div className="card-h"><h2><Icon name="clock" size="s" />{t('org.workTime')}</h2></div>
          <div className="card-b">
            <div className="field">
              <span className="lb" id="og-days">{t('org.workDays')}</span>
              <div className="days" role="group" aria-labelledby="og-days" aria-describedby="og-days-hint">
                {[0, 1, 2, 3, 4, 5, 6].map((day) => {
                  const full = formatWeekday(weekdayDate(day), i18n.language);
                  const short = i18n.language === 'he' ? HEBREW_DAYS[day] : full.slice(0, 3);
                  return (
                    <button key={day} type="button" className={`dayb ${draft.workDays.includes(day) ? 'on' : ''}`} aria-pressed={draft.workDays.includes(day)} aria-label={i18n.language === 'he' ? `${short} ${full}` : undefined} title={full} onClick={() => toggleDay(day)}>
                      {short}
                    </button>
                  );
                })}
              </div>
              <span className="hint" id="og-days-hint">{t('org.workDaysHint')}</span>
              <FieldError id="og-days-err">{daysError}</FieldError>
            </div>
            <div className="field" style={{ maxWidth: 320 }}>
              <span className="lb" id="og-hours">{t('org.workHours')}</span>
              <div className="row-flex" style={{ flexWrap: 'nowrap' }} role="group" aria-labelledby="og-hours">
                <input className={`inp ${hoursError ? 'bad' : ''}`} type="time" value={draft.workHours.start} aria-label={t('org.hoursFrom')} aria-invalid={!!hoursError} onChange={(e) => set({ workHours: { ...draft.workHours, start: e.target.value } })} />
                <span className="muted">–</span>
                <input className={`inp ${hoursError ? 'bad' : ''}`} type="time" value={draft.workHours.end} aria-label={t('org.hoursTo')} aria-invalid={!!hoursError} aria-describedby={hoursError ? 'og-hours-err' : undefined} onChange={(e) => set({ workHours: { ...draft.workHours, end: e.target.value } })} />
              </div>
              <FieldError id="og-hours-err">{hoursError}</FieldError>
            </div>
          </div>
        </section>
        <HolidaysCard holidays={draft.holidays} onChange={(holidays) => set({ holidays })} />
      </div>
    </div>
  );
}

function Settings() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const settings = useOrgSettings();
  if (settings.data) return <OrgForm key={settings.data.updatedAt} saved={settings.data} />;
  return (
    <div className="page">
      <h1 className="sr">{t('shell.orgSettings')}</h1>
      {settings.error ? <div role="alert">{errorText(settings.error)}</div> : <div role="status" className="muted">{t('common.loading')}</div>}
    </div>
  );
}

/** Screen 14. The two-factor policy arrives in Milestone 3 and the morning summary time in Milestone 12. */
export function OrgSettingsPage() {
  return <AdminOnly action="org.manageSettings"><Settings /></AdminOnly>;
}
