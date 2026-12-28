import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';

export interface CompanyBrandingDetails {
  companyName?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  website?: string;
  signatoryName?: string;
  signatoryTitle?: string;
}

export interface TemplateInput {
  code: string;
  name: string;
  category: string;
  language?: 'en' | 'ta';
  pageSize?: 'A4' | 'A5' | 'THERMAL_80MM';
  htmlTemplate: string;
  logoDataUrl?: string | null;
  signatureDataUrl?: string | null;
  sealDataUrl?: string | null;
  companyDetails?: CompanyBrandingDetails;
  isActive?: boolean;
}

interface BrandingRow {
  id: string;
  logo_data_url: string | null;
  signature_data_url: string | null;
  seal_data_url: string | null;
  company_details_json: CompanyBrandingDetails | null;
}

@Injectable()
export class DocumentStudioService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  private escapeHtml(val: string): string {
    return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /**
   * Safe placeholder interpolation ({{key}}) — never executes arbitrary code.
   */
  interpolateTemplate(htmlTemplate: string, values: Record<string, string>): string {
    return htmlTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
      return this.escapeHtml(values[key] ?? '');
    });
  }

  async listTemplates(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const rows = await tx.documentTemplate.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { code: 'asc' },
      });
      const brandingRows = await tx.$queryRaw<BrandingRow[]>`
        SELECT id, logo_data_url, signature_data_url, seal_data_url, company_details_json
          FROM app.document_templates
         WHERE tenant_id = ${actor.tenantId}::uuid
      `;
      const bMap = new Map(brandingRows.map((b) => [b.id, b]));
      return rows.map((r) => {
        const b = bMap.get(r.id);
        return {
          ...r,
          logoDataUrl: b?.logo_data_url ?? null,
          signatureDataUrl: b?.signature_data_url ?? null,
          sealDataUrl: b?.seal_data_url ?? null,
          companyDetails: b?.company_details_json ?? {},
        };
      });
    });
  }

  async createTemplate(actor: AuthenticatedActor, input: TemplateInput, correlationId: string) {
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
          isActive: input.isActive ?? true,
        },
      });
      await tx.$executeRaw`
        UPDATE app.document_templates
           SET logo_data_url = ${input.logoDataUrl ?? null},
               signature_data_url = ${input.signatureDataUrl ?? null},
               seal_data_url = ${input.sealDataUrl ?? null},
               company_details_json = ${JSON.stringify(input.companyDetails ?? {})}::jsonb
         WHERE id = ${created.id}::uuid AND tenant_id = ${actor.tenantId}::uuid
      `;
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DOCUMENT_TEMPLATE_CREATED',
        entityType: 'DOCUMENT_TEMPLATE',
        entityId: created.id,
        afterJson: { code: created.code, language: created.language },
        correlationId,
      });
      return {
        ...created,
        logoDataUrl: input.logoDataUrl ?? null,
        signatureDataUrl: input.signatureDataUrl ?? null,
        sealDataUrl: input.sealDataUrl ?? null,
        companyDetails: input.companyDetails ?? {},
      };
    });
  }

  async updateTemplate(
    actor: AuthenticatedActor,
    id: string,
    input: Partial<TemplateInput>,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.documentTemplate.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) {
        throw new NotFoundException({ code: 'TEMPLATE_NOT_FOUND', detail: 'Document template was not found.' });
      }
      const updated = await tx.documentTemplate.update({
        where: { id },
        data: {
          ...(input.code !== undefined ? { code: input.code.trim().toUpperCase() } : {}),
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.language !== undefined ? { language: input.language } : {}),
          ...(input.pageSize !== undefined ? { pageSize: input.pageSize } : {}),
          ...(input.htmlTemplate !== undefined ? { htmlTemplate: input.htmlTemplate } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      if (
        input.logoDataUrl !== undefined ||
        input.signatureDataUrl !== undefined ||
        input.sealDataUrl !== undefined ||
        input.companyDetails !== undefined
      ) {
        await tx.$executeRaw`
          UPDATE app.document_templates
             SET logo_data_url = COALESCE(${input.logoDataUrl ?? null}, logo_data_url),
                 signature_data_url = COALESCE(${input.signatureDataUrl ?? null}, signature_data_url),
                 seal_data_url = COALESCE(${input.sealDataUrl ?? null}, seal_data_url),
                 company_details_json = COALESCE(${input.companyDetails ? JSON.stringify(input.companyDetails) : null}::jsonb, company_details_json)
           WHERE id = ${id}::uuid AND tenant_id = ${actor.tenantId}::uuid
        `;
      }
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DOCUMENT_TEMPLATE_UPDATED',
        entityType: 'DOCUMENT_TEMPLATE',
        entityId: id,
        afterJson: { code: updated.code, name: updated.name },
        correlationId,
      });
      return updated;
    });
  }

  async deleteTemplate(actor: AuthenticatedActor, id: string, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'documents.register.doc.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.documentTemplate.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) {
        throw new NotFoundException({ code: 'TEMPLATE_NOT_FOUND', detail: 'Document template was not found.' });
      }
      await tx.documentTemplate.delete({ where: { id } });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DOCUMENT_TEMPLATE_DELETED',
        entityType: 'DOCUMENT_TEMPLATE',
        entityId: id,
        beforeJson: { code: existing.code, name: existing.name },
        correlationId,
      });
      return { deleted: true, id };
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

      const brandingRows = await tx.$queryRaw<BrandingRow[]>`
        SELECT id, logo_data_url, signature_data_url, seal_data_url, company_details_json
          FROM app.document_templates
         WHERE id = ${tpl.id}::uuid AND tenant_id = ${actor.tenantId}::uuid
      `;
      const b = brandingRows[0];
      const branding = b?.company_details_json ?? {};
      const docNo = `DOC-${Date.now().toString().slice(-6)}`;
      const mergedValues: Record<string, string> = {
        document_number: docNo,
        document_date: new Date().toISOString().slice(0, 10),
        company_name: branding.companyName || 'DASA TECH Manufacturing Pvt Ltd',
        company_address: branding.address || '',
        company_gstin: branding.gstin || '',
        company_phone: branding.phone || '',
        company_email: branding.email || '',
        ...input.placeholders,
      };

      const bodyHtml = this.interpolateTemplate(tpl.htmlTemplate, mergedValues);

      const headerHtml = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1e293b;padding-bottom:12px;margin-bottom:16px;">
          <div style="display:flex;gap:12px;align-items:center;">
            ${b?.logo_data_url ? `<img src="${b.logo_data_url}" alt="Company Logo" style="max-height:56px;max-width:140px;object-fit:contain;" />` : ''}
            <div>
              <div style="font-size:18px;font-weight:700;color:#0f172a;">${this.escapeHtml(mergedValues.company_name ?? '')}</div>
              ${branding.address ? `<div style="font-size:12px;color:#475569;">${this.escapeHtml(branding.address)}</div>` : ''}
              <div style="font-size:11px;color:#64748b;">
                ${[branding.gstin ? `GSTIN: ${this.escapeHtml(branding.gstin)}` : '', branding.phone ? `Tel: ${this.escapeHtml(branding.phone)}` : '', branding.email ? this.escapeHtml(branding.email) : ''].filter(Boolean).join(' • ')}
              </div>
            </div>
          </div>
          <div style="text-align:right;font-size:12px;color:#334155;">
            <div style="font-weight:700;">${this.escapeHtml(tpl.name)}</div>
            <div>Ref: ${this.escapeHtml(docNo)}</div>
            <div>Date: ${this.escapeHtml(mergedValues.document_date ?? '')}</div>
          </div>
        </div>
      `;

      const footerHtml =
        b?.signature_data_url || b?.seal_data_url || branding.signatoryName
          ? `
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:28px;padding-top:12px;border-top:1px solid #cbd5e1;">
          <div>
            ${b?.seal_data_url ? `<img src="${b.seal_data_url}" alt="Company Seal" style="max-height:64px;max-width:120px;object-fit:contain;" />` : ''}
          </div>
          <div style="text-align:right;">
            ${b?.signature_data_url ? `<img src="${b.signature_data_url}" alt="Digital Signature" style="max-height:48px;max-width:160px;object-fit:contain;margin-left:auto;" />` : ''}
            <div style="font-size:12px;font-weight:600;color:#0f172a;">${this.escapeHtml(branding.signatoryName || 'Authorized Signatory')}</div>
            ${branding.signatoryTitle ? `<div style="font-size:11px;color:#64748b;">${this.escapeHtml(branding.signatoryTitle)}</div>` : ''}
          </div>
        </div>
      `
          : '';

      const rendered = `<div style="font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">${headerHtml}${bodyHtml}${footerHtml}</div>`;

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
        take: 100,
      }),
    );
  }
}
