import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { createProjectSchema } from '@taskflow/contracts';
import type { ProjectVisibility } from '@taskflow/domain';
import { Icon } from '@taskflow/ui';
import { FieldError } from '../../components/FieldError';
import { Modal } from '../../components/Modal';
import { ApiError } from '../../lib/api';
import { useCreateProject } from '../../lib/projects';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';

export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateProject();
  const toast = useToast();
  const errorText = useErrorText();
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<ProjectVisibility>('private');
  const [errors, setErrors] = useState<{ name?: string | undefined; key?: string | undefined }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = createProjectSchema.safeParse({ name, key, description, visibility });
    if (!parsed.success) {
      const bad = new Set(parsed.error.issues.map((i) => i.path[0]));
      setErrors({
        name: bad.has('name') ? t('projects.errors.nameTooShort') : undefined,
        key: bad.has('key') ? t('projects.errors.keyInvalid') : undefined,
      });
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: (project) => {
        toast(t('projects.created', { name: project.name }));
        void navigate(`/projects/${project.id}`);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'PROJECT_KEY_TAKEN') setErrors({ key: errorText(error) });
        else toast(errorText(error), 'error');
      },
    });
  };

  return (
    <Modal
      icon="folder"
      title={t('projects.newProject')}
      sub={t('projects.newProjectSub')}
      wide
      onClose={onClose}
      footer={
        <button className="btn primary" type="submit" form="project-form" disabled={create.isPending}><Icon name="plus" size="s" />{t('projects.create')}</button>
      }
    >
      <form id="project-form" onSubmit={submit} noValidate>
        <div className="form-grid">
          <div className="field">
            <label className="lb" htmlFor="np-name">{t('projects.name')} <span className="req" aria-hidden="true">*</span></label>
            <input id="np-name" className={`inp ${errors.name ? 'bad' : ''}`} value={name} maxLength={120} required aria-invalid={!!errors.name} aria-describedby={errors.name ? 'np-name-err' : undefined} onChange={(e) => setName(e.target.value)} />
            <FieldError id="np-name-err">{errors.name}</FieldError>
          </div>
          <div className="field">
            <label className="lb" htmlFor="np-key">{t('projects.key')} <span className="req" aria-hidden="true">*</span></label>
            <input id="np-key" className={`inp ${errors.key ? 'bad' : ''}`} dir="ltr" value={key} maxLength={4} required placeholder="OPS" aria-invalid={!!errors.key} aria-describedby={errors.key ? 'np-key-err np-key-hint' : 'np-key-hint'} onChange={(e) => setKey(e.target.value.toUpperCase())} />
            <FieldError id="np-key-err">{errors.key}</FieldError>
            <span className="hint" id="np-key-hint">{t('projects.keyHint')}</span>
          </div>
        </div>
        <div className="field">
          <label className="lb" htmlFor="np-desc">{t('projects.description')}</label>
          <textarea id="np-desc" className="inp" style={{ minHeight: 64 }} value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="field">
          <label className="lb" htmlFor="np-vis">{t('projects.visibility')}</label>
          <select id="np-vis" className="inp" value={visibility} onChange={(e) => setVisibility(e.target.value as ProjectVisibility)}>
            <option value="private">{t('projects.private')} – {t('projects.privateHint')}</option>
            <option value="org">{t('projects.org')} – {t('projects.orgHint')}</option>
          </select>
        </div>
      </form>
    </Modal>
  );
}
