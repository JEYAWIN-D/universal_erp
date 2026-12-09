import { Worker, type Job } from 'bullmq';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';

export interface TenantJobPayload {
  tenantId: string;
  actorId: string;
  correlationId: string;
  eventType: string;
  aggregateId: string;
}

const prisma = new PrismaClient();
const redisUrl = process.env['REDIS_URL'] ?? 'redis://localhost:6379';

/**
 * BullMQ worker (D-11): every job carries tenantId, actorId, and correlationId,
 * and sets PostgreSQL RLS tenant context before any database call.
 */
const worker = new Worker<TenantJobPayload>(
  'erp-domain-events',
  async (job: Job<TenantJobPayload>) => {
    const { tenantId, eventType, aggregateId, correlationId } = job.data;
    if (!tenantId) {
      throw new Error('Job rejected: missing tenantId');
    }

    await withTenantTransaction(prisma, tenantId, async (tx) => {
      await tx.outboxEvent.updateMany({
        where: { tenantId, aggregateId, eventType, processedAt: null },
        data: { processedAt: new Date() },
      });
    });

    console.log(JSON.stringify({ msg: 'Processed outbox job', tenantId, eventType, aggregateId, correlationId }));
  },
  {
    connection: { url: redisUrl },
    concurrency: 5,
  },
);

worker.on('failed', (job, err) => {
  console.error(JSON.stringify({ msg: 'Job failed', jobId: job?.id, error: err.message }));
});
