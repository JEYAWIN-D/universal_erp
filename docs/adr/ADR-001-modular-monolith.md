# ADR-001: Modular Monolith in a pnpm + Turborepo Workspace

- **Status:** Accepted
- **Date:** 2026-12-09
- **References:** D-1, D-16

## Context
We need strong domain boundaries across 15+ ERP modules while keeping transactional consistency (e.g., PO receipt → stock ledger + journal entry in one atomic DB commit) and fast iteration for a small team.

## Decision
Build a **Modular Monolith** (`apps/api`, `apps/worker`, `apps/web`) inside a `pnpm` + Turborepo monorepo with shared packages (`shared-types`, `validation`, `api-client`, `ui`, `configuration`).
- Modules communicate only via exported public service interfaces or transactional outbox domain events.
- Enforce boundaries in CI using `dependency-cruiser` and ESLint rules.

## Consequences
- **Positive:** Single-transaction ACID guarantees across procurement, inventory, and finance; zero distributed-transaction overhead; single deployment pipeline.
- **Negative:** Requires discipline to prevent cross-module table joins; mitigated by automated `dependency-cruiser` checks.
