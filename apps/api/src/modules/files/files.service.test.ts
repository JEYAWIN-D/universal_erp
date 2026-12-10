import { describe, it, expect } from 'vitest';
import { PolicyService } from '../iam/policy.service.js';
import { CustomFieldsService } from '../config/custom-fields.service.js';
import { FilesService } from './files.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

describe('Slice C (Tier 3 Custom Fields, Two-Step File Upload, ImportBatch Rollback)', () => {
  const actor: any = {
    userId: 'u1',
    tenantId: 'tenant-a',
    email: 'admin@a.com',
    permissions: [
      'config.custom_fields.definition.manage',
      'config.custom_fields.definition.read',
      'config.custom_fields.value.write',
      'files.objects.file.create',
      'files.imports.batch.create',
      'files.imports.batch.commit',
      'files.imports.batch.rollback',
    ],
    recordScope: 'COMPANY',
    maxApprovalAmount: null,
    sessionId: 's1',
  };

  it('enforces max 20 custom fields per form (D-3)', async () => {
    let count = 20;
    const mockTx: any = {
      $executeRaw: async () => 1,
      customFieldDefinition: {
        count: async () => count,
        create: async ({ data }: any) => data,
      },
    };
    const cf = new CustomFieldsService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
    );

    await expect(
      cf.defineField(actor, {
        entityType: 'PURCHASE_ORDER',
        fieldKey: 'estate_block',
        label: 'Estate Block',
        fieldType: 'TEXT',
        isRequired: false,
      }),
    ).rejects.toThrow(DomainConflictException);

    count = 1;
    const created = await cf.defineField(actor, {
      entityType: 'PURCHASE_ORDER',
      fieldKey: 'estate_block',
      label: 'Estate Block',
      fieldType: 'TEXT',
      isRequired: false,
    });
    expect(created.fieldKey).toBe('estate_block');
  });

  it('creates tenant-prefixed two-step upload intent, confirms, and supports ImportBatch dry-run/commit/rollback', async () => {
    const files = new Map<string, any>();
    const batches = new Map<string, any>();
    const items = new Map<string, any>();

    const mockTx: any = {
      $executeRaw: async () => 1,
      fileObject: {
        create: async ({ data }: any) => { files.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => files.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const f = files.get(where.id);
          Object.assign(f, data);
          return f;
        },
      },
      importBatch: {
        create: async ({ data }: any) => { batches.set(data.id, data); return data; },
        findFirst: async ({ where }: any) => batches.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const b = batches.get(where.id);
          Object.assign(b, data);
          return b;
        },
      },
      item: {
        create: async ({ data }: any) => { items.set(data.id, data); return data; },
        deleteMany: async ({ where }: any) => {
          for (const id of where.id.in) items.delete(id);
        },
      },
    };

    const service = new FilesService(
      { $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx) } as any,
      new PolicyService(),
      { recordEvent: async () => ({}) } as any,
    );

    // Two-step upload
    const intent = await service.createUploadIntent(actor, {
      fileName: 'invoice.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      sha256: 'a'.repeat(64),
    });
    expect(intent.objectKey.startsWith('tenant-a/')).toBe(true);
    const confirmed = await service.confirmUpload(actor, intent.fileId);
    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.avStatus).toBe('CLEAN');

    // ImportBatch dry-run -> commit -> rollback
    const dry = await service.dryRunImportItems(actor, [
      { sku: 'TEA-01', name: 'Orthodox Tea', uomCode: 'KG' },
      { sku: '', name: 'Bad Row', uomCode: 'KG' },
    ]);
    expect(dry.validRows).toBe(1);
    expect((dry.errorRowsJson as any[]).length).toBe(1);

    const committed = await service.commitImportBatch(
      actor,
      dry.id,
      [{ sku: 'TEA-01', name: 'Orthodox Tea', uomCode: 'KG' }],
      'corr-1',
    );
    expect(committed.status).toBe('COMMITTED');
    expect(items.size).toBe(1);

    const rolledBack = await service.rollbackImportBatch(actor, dry.id, 'corr-2');
    expect(rolledBack.status).toBe('ROLLED_BACK');
    expect(items.size).toBe(0);
  });
});
