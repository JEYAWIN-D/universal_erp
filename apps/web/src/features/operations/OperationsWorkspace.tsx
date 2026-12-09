import React from 'react';
import { Card } from '@custom-erp/ui';

const DISPATCH_STAGES = [
  '1. Picked',
  '2. Packed (Serialized Carton/Pallet)',
  '3. QC Passed (Quarantine → Available)',
  '4. Gate Pass',
  '5. Dispatched (E-Way Bill)',
  '6. Delivered (POD)',
];

export function OperationsWorkspace() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">R2 Operations: Production, QC, Packing &amp; Dispatch</h1>
        <p className="text-sm text-slate-600">
          BOM-snapshotted Production Orders, QC stock-status transitions, serialized ZPL/PDF labels, and full Dispatch chain.
        </p>
      </div>

      <Card title="Sales Order to Delivery Chain">
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {DISPATCH_STAGES.map((stage) => (
            <li
              key={stage}
              className="rounded-[6px] border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-800"
            >
              {stage}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
