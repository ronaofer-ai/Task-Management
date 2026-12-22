import { format } from 'date-fns';
import { enUS, he } from 'date-fns/locale';
import { useTranslation } from 'react-i18next';
import type { Me } from '@taskflow/contracts';
import { EmptyState, Icon, Phase, type IconName } from '@taskflow/ui';
import { useMe } from '../lib/session';

function Kpi({ icon, color, value, label, phase }: { icon: IconName; color: string; value: number; label: string; phase?: string }) {
  return (
    <div className="card kpi" style={{ ['--c' as string]: color }}>
      <div className="ki"><Icon name={icon} size="l" /></div>
      <div>
        <b>{value}</b>
        <span>
          {label}
          {phase ? <Phase label={phase} /> : null}
        </span>
      </div>
    </div>
  );
}

function Section({ icon, color, title, children }: { icon: IconName; color: string; title: string; children: React.ReactNode }) {
  return (
    <section className="card" aria-label={title}>
      <div className="card-h" style={{ ['--c' as string]: color }}>
        <span className="chi"><Icon name={icon} size="s" /></span>
        <h2>{title}</h2>
        <span className="count">0</span>
      </div>
      <div>{children}</div>
    </section>
  );
}

/** Screen 5 – My Work, the home screen. Milestone 1 shows it empty: tasks arrive in later milestones. */
export function MyWorkPage() {
  const { t, i18n } = useTranslation();
  const me = useMe().data as Me;
  const now = new Date();
  const h = now.getHours();
  const greet = h < 12 ? t('myWork.goodMorning') : h < 17 ? t('myWork.goodAfternoon') : t('myWork.goodEvening');
  const first = me.name.split(' ')[0];
  const date = format(now, 'EEEE, d MMMM yyyy', { locale: i18n.language === 'he' ? he : enUS });

  return (
    <div className="page">
      <div className="page-h">
        <div>
          <h1>
            {greet}, {first}
          </h1>
          <p>
            {date} · {me.org.name}
          </p>
        </div>
      </div>
      <div className="kpis">
        <Kpi icon="checklist" color="var(--blue)" value={0} label={t('myWork.kpiOpen')} />
        <Kpi icon="alert" color="var(--crit)" value={0} label={t('myWork.kpiOverdue')} />
        <Kpi icon="clock" color="var(--indigo)" value={0} label={t('myWork.kpiPending')} />
        <Kpi icon="zap" color="var(--warn)" value={0} label={t('myWork.kpiAttention')} phase={t('common.phase', { n: 2 })} />
      </div>
      <div className="mw-grid">
        <Section icon="clock" color="var(--indigo)" title={t('myWork.pendingTitle')}>
          <EmptyState icon="checkc" title={t('myWork.pendingEmpty')} sub={t('myWork.pendingEmptySub')} />
        </Section>
        <Section icon="star" color="var(--crown)" title={t('myWork.ownerTitle')}>
          <EmptyState icon="star" title={t('myWork.ownerEmpty')} />
        </Section>
        <Section icon="checklist" color="var(--blue)" title={t('myWork.assignedTitle')}>
          <EmptyState icon="checklist" title={t('myWork.assignedEmpty')} />
        </Section>
        <Section icon="eye" color="var(--muted)" title={t('myWork.watchTitle')}>
          <EmptyState icon="eye" title={t('myWork.watchEmpty')} sub={t('myWork.watchEmptySub')} />
        </Section>
      </div>
    </div>
  );
}
