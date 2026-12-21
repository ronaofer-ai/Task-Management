import { Module } from '@nestjs/common';

/**
 * Background worker (architecture §7): BullMQ consumers and the scheduler run here.
 * Milestone 1 ships only the empty process; queues arrive with the features that need them.
 */
@Module({})
export class WorkerModule {}
