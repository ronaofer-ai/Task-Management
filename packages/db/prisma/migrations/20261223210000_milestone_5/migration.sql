-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('todo', 'prog', 'review', 'done');

-- CreateEnum
CREATE TYPE "TaskRole" AS ENUM ('owner', 'assignee', 'watcher');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('pct', 'hours');

-- AlterTable
ALTER TABLE "projects" ADD COLUMN "next_task_number" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "history_events" ADD COLUMN "acting_role" TEXT;

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "status" "TaskStatus" NOT NULL DEFAULT 'todo',
    "start_date" DATE NOT NULL,
    "due_date" DATE NOT NULL,
    "milestone_id" UUID,
    "alert_type" "AlertType",
    "alert_value" INTEGER,
    "defer_count" INTEGER NOT NULL DEFAULT 0,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tasks_dates_in_order" CHECK ("due_date" >= "start_date"),
    CONSTRAINT "tasks_alert_point_complete" CHECK (("alert_type" IS NULL) = ("alert_value" IS NULL))
);

-- CreateTable
CREATE TABLE "task_assignments" (
    "task_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "role" "TaskRole" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_assignments_pkey" PRIMARY KEY ("task_id","user_id","role")
);

-- CreateIndex
CREATE UNIQUE INDEX "tasks_project_id_number_key" ON "tasks"("project_id", "number");

-- CreateIndex
CREATE INDEX "tasks_project_id_status_idx" ON "tasks"("project_id", "status");

-- CreateIndex
CREATE INDEX "tasks_milestone_id_idx" ON "tasks"("milestone_id");

-- CreateIndex
CREATE INDEX "task_assignments_user_id_role_idx" ON "task_assignments"("user_id", "role");

-- RACI-1: never two owners.
CREATE UNIQUE INDEX "task_assignments_one_owner_per_task" ON "task_assignments"("task_id") WHERE "role" = 'owner';

-- RACI-4: nobody is both an assignee and a watcher of the same task.
CREATE UNIQUE INDEX "task_assignments_assignee_or_watcher" ON "task_assignments"("task_id", "user_id") WHERE "role" IN ('assignee', 'watcher');

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RACI-1: never without an owner. Checked when the transaction commits, so a task and its owner can be
-- written in two statements. A task that is gone by then needs no owner.
CREATE FUNCTION "task_requires_owner"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    checked UUID;
BEGIN
    IF TG_TABLE_NAME = 'tasks' THEN checked := NEW."id"; ELSE checked := OLD."task_id"; END IF;
    IF EXISTS (SELECT 1 FROM "tasks" WHERE "id" = checked)
       AND NOT EXISTS (SELECT 1 FROM "task_assignments" WHERE "task_id" = checked AND "role" = 'owner') THEN
        RAISE EXCEPTION 'task % has no owner', checked USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER "tasks_require_owner" AFTER INSERT ON "tasks"
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "task_requires_owner"();

CREATE CONSTRAINT TRIGGER "task_assignments_keep_owner" AFTER UPDATE OR DELETE ON "task_assignments"
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "task_requires_owner"();

-- TSK-7: the change log cannot be edited.
CREATE FUNCTION "history_is_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'history_events is append only';
END $$;

CREATE TRIGGER "history_events_append_only" BEFORE UPDATE ON "history_events"
    FOR EACH ROW EXECUTE FUNCTION "history_is_append_only"();
