import { Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES, orgSettingsSchema, type OrgSettings } from '@taskflow/contracts';
import type { Prisma, User } from '@taskflow/db';
import { ApiException } from '../common/api-exception.js';
import { recordHistory } from '../history/history.js';
import { PRISMA, type PrismaClient } from '../prisma.js';

const include = { holidays: { orderBy: { date: 'asc' } } } satisfies Prisma.OrgInclude;

function toDto(org: Prisma.OrgGetPayload<{ include: typeof include }>): OrgSettings {
  return orgSettingsSchema.parse({
    name: org.name,
    timezone: org.timezone,
    workDays: org.workDays,
    workHours: { start: org.workStart, end: org.workEnd },
    holidays: org.holidays.map((h) => ({ date: h.date.toISOString().slice(0, 10), nameHe: h.nameHe, nameEn: h.nameEn })),
    updatedAt: org.updatedAt.toISOString(),
  });
}

/** Screen 14. The controller checks `org.manageSettings` before every call. */
@Injectable()
export class OrgService {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient) {}

  async get(actor: User): Promise<OrgSettings> {
    return toDto(await this.prisma.org.findUniqueOrThrow({ where: { id: actor.orgId }, include }));
  }

  /** Saves the whole screen at once. Only what changed goes into the change log. */
  update(actor: User, input: OrgSettings): Promise<OrgSettings> {
    const orgId = actor.orgId;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "orgs" WHERE "id" = ${orgId}::uuid FOR UPDATE`;
      const current = toDto(await tx.org.findUniqueOrThrow({ where: { id: orgId }, include }));
      if (current.updatedAt !== input.updatedAt) {
        throw new ApiException(409, ERROR_CODES.conflict, 'Settings were changed by someone else', 'admin.errors.CONFLICT');
      }
      const next: OrgSettings = {
        ...input,
        workDays: [...input.workDays].sort((a, b) => a - b),
        holidays: [...input.holidays].sort((a, b) => a.date.localeCompare(b.date)),
      };
      const before: Record<string, Prisma.InputJsonValue> = {};
      const after: Record<string, Prisma.InputJsonValue> = {};
      for (const key of ['name', 'timezone', 'workDays', 'workHours'] as const) {
        const [a, b] = key === 'workHours'
          ? [`${current.workHours.start}-${current.workHours.end}`, `${next.workHours.start}-${next.workHours.end}`]
          : [current[key], next[key]];
        if (JSON.stringify(a) !== JSON.stringify(b)) {
          before[key] = a;
          after[key] = b;
        }
      }
      type Holidays = OrgSettings['holidays'];
      const missingFrom = (list: Holidays, other: Holidays) =>
        list.filter((h) => !other.some((x) => x.date === h.date && x.nameHe === h.nameHe && x.nameEn === h.nameEn));
      const removed = missingFrom(current.holidays, next.holidays);
      const added = missingFrom(next.holidays, current.holidays);
      if (removed.length || added.length) {
        before.holidaysRemoved = removed;
        after.holidaysAdded = added;
      }
      if (Object.keys(after).length === 0) return current;

      if (removed.length) await tx.holiday.deleteMany({ where: { orgId, date: { in: removed.map((h) => new Date(h.date)) } } });
      if (added.length) await tx.holiday.createMany({ data: added.map((h) => ({ ...h, date: new Date(h.date), orgId })) });
      const saved = await tx.org.update({
        where: { id: orgId },
        data: {
          name: next.name,
          timezone: next.timezone,
          workDays: next.workDays,
          workStart: next.workHours.start,
          workEnd: next.workHours.end,
          updatedAt: new Date(),
        },
        include,
      });
      await recordHistory(tx, { orgId, actorId: actor.id, entityType: 'org', entityId: orgId, type: 'org.settings_changed', before, after });
      return toDto(saved);
    });
  }
}
