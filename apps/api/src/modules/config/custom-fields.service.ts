import { Injectable } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { CreateCustomFieldInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

const MAX_CUSTOM_FIELDS_PER_FORM = 20;

/**
 * Tier 3 Governed Custom Fields (D-3).
 * Stored in typed columns (valueText, valueNumber, valueDate, valueBool, valueRef).
 * Posting, stock, and payroll logic never depend on custom fields.
 */
@Injectable()
export class CustomFieldsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  async defineField(actor: AuthenticatedActor, input: CreateCustomFieldInput) {
    this.policy.assertCan({ actor, permission: 'config.custom_fields.definition.manage' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const count = await tx.customFieldDefinition.count({
        where: { tenantId: actor.tenantId, entityType: input.entityType },
      });
      if (count >= MAX_CUSTOM_FIELDS_PER_FORM) {
        throw new DomainConflictException(
          `Maximum ${MAX_CUSTOM_FIELDS_PER_FORM} custom fields allowed per form (${input.entityType}).`,
          undefined,
          'CUSTOM_FIELD_LIMIT_EXCEEDED',
        );
      }

      return tx.customFieldDefinition.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          entityType: input.entityType,
          fieldKey: input.fieldKey,
          label: input.label,
          fieldType: input.fieldType,
          isRequired: input.isRequired,
        },
      });
    });
  }

  async listFields(actor: AuthenticatedActor, entityType: string) {
    this.policy.assertCan({ actor, permission: 'config.custom_fields.definition.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.customFieldDefinition.findMany({
        where: { tenantId: actor.tenantId, entityType },
      }),
    );
  }

  async setFieldValues(
    actor: AuthenticatedActor,
    entityType: string,
    entityId: string,
    values: Array<{
      definitionId: string;
      valueText?: string;
      valueNumber?: string;
      valueDate?: string;
      valueBool?: boolean;
      valueRef?: string;
    }>,
  ) {
    this.policy.assertCan({ actor, permission: 'config.custom_fields.value.write' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const results = [];
      for (const v of values) {
        const saved = await tx.customFieldValue.upsert({
          where: {
            tenantId_definitionId_entityId: {
              tenantId: actor.tenantId,
              definitionId: v.definitionId,
              entityId,
            },
          },
          create: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            definitionId: v.definitionId,
            entityType,
            entityId,
            valueText: v.valueText ?? null,
            valueNumber: v.valueNumber ?? null,
            valueDate: v.valueDate ? new Date(v.valueDate) : null,
            valueBool: v.valueBool ?? null,
            valueRef: v.valueRef ?? null,
          },
          update: {
            valueText: v.valueText ?? null,
            valueNumber: v.valueNumber ?? null,
            valueDate: v.valueDate ? new Date(v.valueDate) : null,
            valueBool: v.valueBool ?? null,
            valueRef: v.valueRef ?? null,
          },
        });
        results.push(saved);
      }
      return results;
    });
  }
}
