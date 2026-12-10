import { Injectable } from '@nestjs/common';
import { PrismaClient, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';

export interface SearchHit {
  module: string;
  entityType: string;
  id: string;
  documentNumber: string;
  label: string;
  status?: string;
}

/**
 * Universal Global Search (Part 4.6).
 * Enforces tenant isolation (RLS) AND per-module RBAC permissions.
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaClient) {}

  async search(actor: AuthenticatedActor, query: string): Promise<SearchHit[]> {
    const q = query.trim();
    if (q.length < 2) return [];

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const hits: SearchHit[] = [];

      if (actor.permissions.includes('procurement.orders.purchase_order.read')) {
        const pos = await tx.purchaseOrder.findMany({
          where: {
            tenantId: actor.tenantId,
            OR: [
              { documentNumber: { contains: q, mode: 'insensitive' } },
              { draftNumber: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: { id: true, documentNumber: true, draftNumber: true, status: true, totalAmount: true },
          take: 10,
        });
        for (const p of pos) {
          hits.push({
            module: 'procurement',
            entityType: 'PURCHASE_ORDER',
            id: p.id,
            documentNumber: p.documentNumber ?? p.draftNumber,
            label: `PO ${p.documentNumber ?? p.draftNumber} (${p.totalAmount})`,
            status: p.status,
          });
        }
      }

      if (actor.permissions.includes('sales.invoices.sales_invoice.read')) {
        const invoices = await tx.salesInvoice.findMany({
          where: {
            tenantId: actor.tenantId,
            documentNumber: { contains: q, mode: 'insensitive' },
          },
          select: { id: true, documentNumber: true, status: true, totalAmount: true },
          take: 10,
        });
        for (const inv of invoices) {
          hits.push({
            module: 'sales',
            entityType: 'SALES_INVOICE',
            id: inv.id,
            documentNumber: inv.documentNumber,
            label: `Invoice ${inv.documentNumber} (${inv.totalAmount})`,
            status: inv.status,
          });
        }
      }

      if (actor.permissions.includes('org.items.item.read')) {
        const items = await tx.item.findMany({
          where: {
            tenantId: actor.tenantId,
            OR: [
              { sku: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: { id: true, sku: true, name: true },
          take: 10,
        });
        for (const it of items) {
          hits.push({
            module: 'inventory',
            entityType: 'ITEM',
            id: it.id,
            documentNumber: it.sku,
            label: `${it.sku} — ${it.name}`,
          });
        }
      }

      if (actor.permissions.includes('projects.projects.project.read')) {
        const projects = await tx.project.findMany({
          where: {
            tenantId: actor.tenantId,
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: { id: true, code: true, name: true, status: true },
          take: 10,
        });
        for (const prj of projects) {
          hits.push({
            module: 'g1',
            entityType: 'PROJECT',
            id: prj.id,
            documentNumber: prj.code,
            label: `Project ${prj.code} — ${prj.name}`,
            status: prj.status,
          });
        }
      }

      return hits;
    });
  }
}
