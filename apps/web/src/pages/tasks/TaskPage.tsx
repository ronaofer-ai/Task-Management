import { Navigate, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useTask } from '../../lib/tasks';
import { TaskDrawer } from './TaskDrawer';

/** The link of one task. It opens on the project's board, or alone for someone who may see the task but not its project (RACI-3). */
export function TaskPage() {
  const { t } = useTranslation();
  const { taskId = '' } = useParams();
  const navigate = useNavigate();
  const task = useTask(taskId).data;
  if (task?.project.canOpen) return <Navigate to={`/projects/${task.project.id}?task=${task.id}`} replace />;
  return (
    <div className="page">
      <h1 className="sr">{t('tasks.titleLabel')}</h1>
      <TaskDrawer id={taskId} onClose={() => void navigate('/')} />
    </div>
  );
}
