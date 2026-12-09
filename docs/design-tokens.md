# Design Tokens (`design-tokens.md`)

Defined once in `packages/ui` as CSS custom properties and Tailwind theme tokens. All text/background pairs must meet **WCAG 2.2 AA (4.5:1 contrast)**.

## 1. Color Palette

### Brand & Mode Accents
| Token | Light Mode Value | Usage |
| :--- | :--- | :--- |
| `--color-primary` | `#1F4E9D` | Primary buttons, active nav, key links (deep corporate blue) |
| `--color-primary-hover` | `#183E7E` | Hover state |
| `--color-primary-pressed` | `#122F61` | Active/pressed state |
| `--color-primary-subtle` | `#EBF1FA` | Active sidebar item bg, subtle highlight |
| `--color-platform-accent` | `#6D28D9` | **Founder Panel only** (distinct violet accent + permanent "Platform Mode" banner) |

*Note: Tenant branding may override `--color-primary` and logo only, and is rejected if contrast against `#FFFFFF` or `#F8FAFC` falls below 4.5:1.*

### Neutrals (Slate Scale)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | App page background |
| `--bg-surface` | `#FFFFFF` | Cards, tables, modals, top bar |
| `--bg-subtle` | `#F1F5F9` | Table headers, zebra/hover rows, inputs |
| `--border-default` | `#E2E8F0` | Card borders, dividers |
| `--text-primary` | `#0F172A` | Headings, primary body text |
| `--text-secondary` | `#475569` | Labels, metadata, breadcrumbs |
| `--text-muted` | `#64748B` | Placeholders, disabled text |

### Semantic Status Colors (Paired with Icons/Labels — Never Color Alone)
| Token | Text / Icon | Subtle Background | Usage |
| :--- | :--- | :--- | :--- |
| `success` | `#15803D` | `#DCFCE7` | Approved, Posted, Paid, Reconciled |
| `warning` | `#B45309` | `#FEF3C7` | Pending Review, Partial, Expiring |
| `danger` | `#B91C1C` | `#FEE2E2` | Rejected, Cancelled, Overdue, Error |
| `info` | `#0369A1` | `#E0F2FE` | Draft, In Transit, Informational |

## 2. Typography & Spacing

- **Font Family:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Base Size:** `14px` (dense desktop screens), `16px` (mobile form inputs to prevent iOS zoom).
- **Numeric Style:** `font-variant-numeric: tabular-nums;` and right-aligned for all monetary amounts and quantities.
- **Spacing Grid:** `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 48px`).
- **Border Radius:** `6px` (inputs, buttons), `8px` (cards, modals).
- **Density Switch:**
  - `Comfortable`: `40px` row height, `16px` card padding.
  - `Compact`: `32px` row height, `12px` card padding.
- **Touch Targets:** Minimum `44px × 44px` on mobile/touch breakpoints (`360px`, `768px`).
