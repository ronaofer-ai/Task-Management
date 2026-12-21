import { Injectable } from '@nestjs/common';
import { allowedProfileActions, type Actor, type ProfileAction } from '@taskflow/domain';

export type Action = ProfileAction;
export type Resource = { type: 'profile'; userId: string };

/** The single place where the server decides permissions (architecture §5.2). */
@Injectable()
export class PolicyService {
  allowedActions(actor: Actor, resource: Resource): Action[] {
    switch (resource.type) {
      case 'profile':
        return allowedProfileActions(actor, resource.userId);
    }
  }

  can(actor: Actor, action: Action, resource: Resource): boolean {
    return this.allowedActions(actor, resource).includes(action);
  }
}
