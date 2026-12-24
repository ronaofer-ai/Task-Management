import { Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@taskflow/contracts';
import {
  allowedOrgActions,
  allowedProfileActions,
  allowedProjectActions,
  allowedProjectListActions,
  allowedTaskActions,
  allowedUserActions,
  type Actor,
  type OrgAction,
  type ProfileAction,
  type ProjectAccess,
  type ProjectAction,
  type ProjectListAction,
  type TaskAccess,
  type TaskAction,
  type UserAction,
  type UserStatus,
} from '@taskflow/domain';
import { ApiException } from '../common/api-exception.js';

interface ActionsByResource {
  profile: ProfileAction;
  org: OrgAction;
  user: UserAction;
  projects: ProjectListAction;
  project: ProjectAction;
  task: TaskAction;
}
export type Resource =
  | { type: 'profile'; userId: string }
  | { type: 'org' }
  | { type: 'user'; id: string; status: UserStatus }
  | { type: 'projects'; managesActiveProject: boolean }
  | ({ type: 'project' } & ProjectAccess)
  | ({ type: 'task' } & TaskAccess);
type ActionOf<R extends Resource> = ActionsByResource[R['type']];

/** The single place where the server decides permissions (architecture §5.2). */
@Injectable()
export class PolicyService {
  allowedActions<R extends Resource>(actor: Actor, resource: R): ActionOf<R>[] {
    const r: Resource = resource;
    const actions = () => {
      switch (r.type) {
        case 'profile':
          return allowedProfileActions(actor, r.userId);
        case 'org':
          return allowedOrgActions(actor);
        case 'user':
          return allowedUserActions(actor, r);
        case 'projects':
          return allowedProjectListActions(actor, r.managesActiveProject);
        case 'project':
          return allowedProjectActions(actor, r);
        case 'task':
          return allowedTaskActions(actor, r);
      }
    };
    return actions() as ActionOf<R>[];
  }

  can<R extends Resource>(actor: Actor, action: ActionOf<R>, resource: R): boolean {
    return this.allowedActions(actor, resource).includes(action);
  }

  /** Throws 403 when the action is not allowed (PRM-4). */
  assert<R extends Resource>(actor: Actor, action: ActionOf<R>, resource: R): void {
    if (!this.can(actor, action, resource)) {
      const messageKey =
        action === 'project.view' ? 'projects.errors.NO_ACCESS'
        : action === 'project.create' ? 'projects.errors.CANNOT_CREATE'
        : action === 'project.createTask' ? 'tasks.errors.CANNOT_CREATE'
        : action === 'task.view' ? 'tasks.errors.NO_ACCESS'
        : resource.type === 'task' ? 'tasks.errors.CANNOT_EDIT'
        : resource.type === 'project' ? 'projects.errors.MANAGERS_ONLY'
        : 'errors.forbidden';
      throw new ApiException(403, ERROR_CODES.forbidden, 'Not allowed', messageKey);
    }
  }
}
