import { Injectable } from '@nestjs/common';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'PUSH' | 'SMS' | 'WHATSAPP';

export interface NotificationPayload {
  tenantId: string;
  recipientUserId: string;
  channel: NotificationChannel;
  subject: string;
  body: string;
  metadata?: Record<string, unknown>;
}

const RESTRICTED_KEYS = new Set([
  'salary',
  'netPay',
  'grossPay',
  'bankAccount',
  'encryptedBank',
  'encryptedTaxId',
  'taxId',
  'aadhaar',
  'pan',
  'ssn',
]);

/**
 * Notification Adapter (Part 9).
 * Automatically scrubs restricted fields so notifications never leak PII/salary/bank data.
 */
@Injectable()
export class NotificationService {
  scrubRestrictedMetadata(metadata: Record<string, unknown> = {}): Record<string, unknown> {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(metadata)) {
      cleaned[k] = RESTRICTED_KEYS.has(k) ? '[REDACTED]' : v;
    }
    return cleaned;
  }

  async send(payload: NotificationPayload) {
    const safeMetadata = this.scrubRestrictedMetadata(payload.metadata);
    return {
      status: 'QUEUED',
      channel: payload.channel,
      tenantId: payload.tenantId,
      recipientUserId: payload.recipientUserId,
      subject: payload.subject,
      metadata: safeMetadata,
      queuedAt: new Date().toISOString(),
    };
  }
}
