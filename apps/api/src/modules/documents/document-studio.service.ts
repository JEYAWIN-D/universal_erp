import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class DocumentStudioService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Safe placeholder interpolation ({{key}}) — never executes arbitrary code.
   */
  interpolateTemplate(htmlTemplate: string, values: Record<string, string>): string {
    return htmlTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
      const val = values[key] ?? '';
      return val
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    });
  }

  async listTemplates(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.documentTemplate.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { code: 'asc' },
      }),
    );
  }

  async createTemplate(
    actor: AuthenticatedActor,
    input: {
      code: string;
      name: string;
      category: string;
      language?: 'en' | 'ta';
      pageSize?: 'A4' | 'A5' | 'THERMAL_80MM';
      htmlTemplate: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const created = await tx.documentTemplate.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          category: input.category,
          language: input.language ?? 'en',
          pageSize: input.pageSize ?? 'A4',
          htmlTemplate: input.htmlTemplate,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DOCUMENT_TEMPLATE_CREATED',
        entityType: 'DOCUMENT_TEMPLATE',
        entityId: created.id,
        afterJson: { code: created.code, language: created.language },
        correlationId,
      });
      return created;
    });
  }

  async renderDocument(
    actor: AuthenticatedActor,
    input: {
      templateId: string;
      sourceDocType: string;
      sourceDocId?: string;
      placeholders: Record<string, string>;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const tpl = await tx.documentTemplate.findFirst({
        where: { tenantId: actor.tenantId, id: input.templateId },
      });
      if (!tpl) {
        throw new NotFoundException({ code: 'TEMPLATE_NOT_FOUND', detail: 'Document template was not found.' });
      }

      const docNo = `DOC-${Date.now().toString().slice(-6)}`;
      const rendered = this.interpolateTemplate(tpl.htmlTemplate, {
        document_number: docNo,
        document_date: new Date().toISOString().slice(0, 10),
        ...input.placeholders,
      });

      const generated = await tx.generatedDocument.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          templateId: tpl.id,
          documentNumber: docNo,
          sourceDocType: input.sourceDocType,
          sourceDocId: input.sourceDocId ?? null,
          renderedContent: rendered,
          generatedBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DOCUMENT_GENERATED',
        entityType: 'GENERATED_DOCUMENT',
        entityId: generated.id,
        afterJson: { documentNumber: docNo, templateCode: tpl.code },
        correlationId,
      });

      return generated;
    });
  }

  async listGenerated(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.generatedDocument.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { generatedAt: 'desc' },
        take: 50,
      }),
    );
  }
}
