# Permission Matrix & Access Control (`permission-matrix.md`)

Authorization is **deny-by-default**, enforced exclusively on the server by `PolicyService`. Frontend `usePermission()` only hides/disables UI affordances.

## 1. Permission Key Format

```text
<module>.<submodule>.<form>.<action>
```
Examples:
- `procurement.orders.purchase_order.read`
- `procurement.orders.purchase_order.create`
- `procurement.orders.purchase_order.approve`
- `finance.journals.journal_entry.post`
- `hrms.payroll.employee_salary.read_restricted`

## 2. Authorization Evaluation Pipeline (`PolicyService`)

Every request passes through five checks in order:
1. **Tenant & Subscription Check:** Is the module enabled in the tenant's active `ConfigVersion` and `Subscription`?
2. **Action Permission:** Does the user's active role(s) or non-expired temporary grant/delegation include the required permission key?
3. **Record Scope:** Does the target record fall within the user's scope (`OWN`, `DEPARTMENT`, `BRANCH`, `WAREHOUSE`, `COMPANY`, `ALL_COMPANIES`)?
4. **Approval Amount Limit:** For `.approve` actions, is `document.totalAmount <= role.maxApprovalAmount` (in base currency)?
5. **Segregation of Duties (Maker-Checker):** Is `actorId !== document.createdBy`? (Unless company-level exception is enabled AND written justification is provided and audited.)

## 3. R1 Role Templates (Seeded in `platform` / `seed:reference`)

| Role | Scope | Key Capabilities | Restrictions |
| :--- | :--- | :--- | :--- |
| **Platform Founder** | Platform | Manage tenants, plans, modules, config versions, break-glass grants. | **Zero** default tenant data access (requires break-glass D-4). |
| **Platform Support** | Platform | View tenant health, usage metrics, job queues. | **Zero** tenant data access without approved break-glass ticket. |
| **Tenant Admin** | Company | Manage users, roles, delegations, branches, number series, config. | Cannot bypass maker-checker or edit posted ledgers. |
| **Purchase Officer** | Branch | Create/edit/submit requisitions, RFQs, POs, GRNs. | Cannot approve own POs; cannot post finance journals. |
| **Purchase Manager** | Company | Approve POs up to configured limit; view vendor pricing. | Cannot approve own created POs. |
| **Warehouse Keeper** | Warehouse | Receive GRNs, issue stock, transfers, physical counts. | Cannot view restricted HR/salary or post manual journals. |
| **Sales Executive** | Branch | Create quotations, sales orders, deliveries. | Discount capped by price-list/authority limit. |
| **Accountant** | Company | Manage COA, post invoices/journals, bank reconciliation, close periods. | Cannot edit/delete posted entries (reversal only). |
| **HR / Payroll Officer** | Company | Manage employees, attendance, piece-rate logs, draft payroll runs. | Restricted fields logged on read; cannot approve/pay own payroll. |
| **Director / Approver** | Company | Dashboards, high-value approvals, financial & payroll reports. | Read-only on operational entry; maker-checker enforced. |
| **External Auditor** | Read-Only | View ledgers, reports, audit trail, document chains (scoped by period). | Zero write/create/approve permissions. |

## 4. Field-Level Data Classification (D-15)

| Class | Examples | Storage | Export / Read Rule |
| :--- | :--- | :--- | :--- |
| `PUBLIC` | Item code, UoM name, public catalog | Plaintext | Standard RBAC |
| `INTERNAL` | PO numbers, stock balances, internal notes | Plaintext | Standard RBAC + RLS |
| `CONFIDENTIAL` | Vendor quotes, customer pricing, margins | Plaintext (TLS/disk encrypted) | Explicit field permission |
| `RESTRICTED` | Salary, bank account, Aadhaar/PAN/SSN, tax IDs | **KMS per-tenant encrypted** | Explicit `read_restricted` permission; masked in exports by default; **every read logged** in `audit.restricted_read_logs` |
