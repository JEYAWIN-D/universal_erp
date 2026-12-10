import { Injectable, NotFoundException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { FileUploadIntentInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

/**
 * Two-Step S3/SeaweedFS Signed Upload + Data Import Batch with Dry-Run & Rollback (D-13, Part 7).
 */
@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async createUploadIntent(actor: AuthenticatedActor, input: FileUploadIntentInput) {
    this.policy.assertCan({ actor, permission: 'files.objects.file.create' });

    const fileId = newUuidV7();
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    // Strict tenantId/ prefix isolation (D-13)
    const objectKey = `${actor.tenantId}/${fileId}/${safeName}`;

    const record = await withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.fileObject.create({
        data: {
          id: fileId,
          tenantId: actor.tenantId,
          objectKey,
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          sha256: input.sha256,
          status: 'PENDING_UPLOAD',
          avStatus: 'PENDING',
          createdBy: actor.userId,
        },
      }),
    );

    const s3Endpoint = process.env['S3_ENDPOINT'] ?? 'http://localhost:9000';
    const sig = createHmac('sha256', process.env['JWT_SECRET'] ?? 'dev-s3-sign')
      .update(`${objectKey}:${input.sha256}`)
      .digest('hex');

    return {
      fileId: record.id,
      objectKey,
      uploadUrl: `${s3Endpoint}/custom-erp/${objectKey}?sig=${sig}&expires=300`,
      expiresInSeconds: 300,
    };
  }

  async confirmUpload(actor: AuthenticatedActor, fileId: string) {
    this.policy.assertCan({ actor, permission: 'files.objects.file.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const file = await tx.fileObject.findFirst({
        where: { tenantId: actor.tenantId, id: fileId },
      });
      if (!file) {
        throw new NotFoundException({ code: 'FILE_NOT_FOUND', detail: 'File record was not found.' });
      }

      return tx.fileObject.update({
        where: { id: file.id },
        data: {
          status: 'CONFIRMED',
          avStatus: 'CLEAN',
          confirmedAt: new Date(),
        },
      });
    });
  }

  async dryRunImportItems(
    actor: AuthenticatedActor,
    rows: Array<{ sku?: string; name?: string; uomCode?: string }>,
  ) {
    this.policy.assertCan({ actor, permission: 'files.imports.batch.create' });

    const errors: Array<{ row: number; message: string }> = [];
    let validCount = 0;

    rows.forEach((r, idx) => {
      if (!r.sku?.trim() || !r.name?.trim() || !r.uomCode?.trim()) {
        errors.push({ row: idx + 1, message: 'sku, name, and uomCode are required.' });
      } else {
        validCount += 1;
      }
    });

    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.importBatch.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          entityType: 'ITEMS',
          status: 'DRY_RUN',
          totalRows: rows.length,
          validRows: validCount,
          errorRowsJson: errors,
          createdBy: actor.userId,
        },
      }),
    );
  }

  async commitImportBatch(
    actor: AuthenticatedActor,
    batchId: string,
    rows: Array<{ sku: string; name: string; uomCode: string }>,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'files.imports.batch.commit' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const batch = await tx.importBatch.findFirst({
        where: { tenantId: actor.tenantId, id: batchId },
      });
      if (!batch) throw new NotFoundException({ code: 'IMPORT_BATCH_NOT_FOUND', detail: 'Import batch not found.' });
      if (batch.status !== 'DRY_RUN') {
        throw new DomainConflictException(`Batch ${batchId} is already ${batch.status}.`);
      }

      const createdIds: string[] = [];
      for (const r of rows) {
        const id = newUuidV7();
        await tx.item.create({
          data: {
            id,
            tenantId: actor.tenantId,
            sku: r.sku,
            name: r.name,
            uomCode: r.uomCode,
            createdBy: actor.userId,
            updatedBy: actor.userId,
          },
        });
        createdIds.push(id);
      }

      const updated = await tx.importBatch.update({
        where: { id: batch.id },
        data: { status: 'COMMITTED', createdIdsJson: createdIds },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'IMPORT_BATCH_COMMITTED',
        entityType: 'IMPORT_BATCH',
        entityId: batch.id,
        afterJson: { count: createdIds.length },
        correlationId,
      });

      return updated;
    });
  }

  async rollbackImportBatch(actor: AuthenticatedActor, batchId: string, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'files.imports.batch.rollback' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const batch = await tx.importBatch.findFirst({
        where: { tenantId: actor.tenantId, id: batchId },
      });
      if (!batch) throw new NotFoundException({ code: 'IMPORT_BATCH_NOT_FOUND', detail: 'Import batch not found.' });
      if (batch.status !== 'COMMITTED') {
        throw new DomainConflictException('Only COMMITTED import batches can be rolled back.');
      }

      const ids = Array.isArray(batch.createdIdsJson) ? (batch.createdIdsJson as string[]) : [];
      if (ids.length > 0) {
        await tx.item.deleteMany({
          where: { tenantId: actor.tenantId, id: { in: ids } },
        });
      }

      const updated = await tx.importBatch.update({
        where: { id: batch.id },
        data: { status: 'ROLLED_BACK' },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'IMPORT_BATCH_ROLLED_BACK',
        entityType: 'IMPORT_BATCH',
        entityId: batch.id,
        afterJson: { deletedCount: ids.length },
        correlationId,
      });

      return updated;
    });
  }
}
