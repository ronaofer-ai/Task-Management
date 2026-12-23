import { useTranslation } from 'react-i18next';
import { EmptyState, Icon } from '@taskflow/ui';
import { useOpenProject } from './ProjectLayout';

/** Screen 7, empty. Tasks, and the button that creates the first one, start working in Milestone 5. */
export function BoardPage() {
  const { t } = useTranslation();
  const project = useOpenProject();
  const consultant = project.myRole === 'consultant';
  return (
    <div className="page" style={{ paddingTop: 18 }}>
      <div className="card">
        <EmptyState
          icon="board"
          title={t(consultant ? 'projects.boardConsultant' : 'projects.boardEmpty')}
          sub={t(consultant ? 'projects.boardConsultantSub' : 'projects.boardEmptySub')}
          action={
            project.allowedActions.includes('project.createTask') ? (
              <>
                <button type="button" className="btn primary" disabled aria-describedby="first-task-hint"><Icon name="plus" size="s" />{t('projects.firstTask')}</button>
                <div className="hint" id="first-task-hint" style={{ marginTop: 8 }}>{t('projects.firstTaskSoon')}</div>
              </>
            ) : null
          }
        />
      </div>
    </div>
  );
}
