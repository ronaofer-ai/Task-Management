import type { ReactNode } from 'react';
import { Icon } from './Icon.js';
import type { IconName } from './icons.js';

/** One sentence about the state + one line on what will appear (writing rules). */
export function EmptyState({ icon, title, sub, action }: { icon: IconName; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="eic">
        <Icon name={icon} size="l" />
      </div>
      <b>{title}</b>
      {sub ? <div className="sm">{sub}</div> : null}
      {action ? <div style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  );
}
