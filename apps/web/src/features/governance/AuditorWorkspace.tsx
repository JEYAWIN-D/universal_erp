import React from 'react';
import { Card } from '@custom-erp/ui';

export function AuditorWorkspace() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">R3 Auditor Workspace &amp; Governance</h1>
        <p className="text-sm text-slate-600">
          Read-only scoped audit engagements, sampling, findings &amp; CAPA tracking, OIDC/SAML SSO, and mobile delta readiness.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card title="Audit Engagement Lifecycle">
          <ul className="space-y-2 text-sm text-slate-700">
            <li>1. Plan engagement scoped by Company, Branch, Module &amp; Period</li>
            <li>2. Inspect immutable hash-chained <code>audit.audit_events</code> &amp; Document Chains</li>
            <li>3. Log Findings (S1–S4), Root Cause, CAPA &amp; Management Response</li>
            <li>4. Sign off (blocked while any S1 or S2 finding remains OPEN)</li>
          </ul>
        </Card>
        <Card title="Enterprise SSO &amp; Mobile Sync">
          <ul className="space-y-2 text-sm text-slate-700">
            <li>• OIDC &amp; SAML 2.0 provider configuration per tenant</li>
            <li>• Mobile device push-token registration (<code>/api/v1/mobile/devices/register</code>)</li>
            <li>• Delta sync with tombstones (<code>/api/v1/mobile/delta?updatedSince=...</code>)</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
