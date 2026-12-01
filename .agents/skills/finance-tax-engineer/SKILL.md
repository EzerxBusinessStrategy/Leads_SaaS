---
name: finance-tax-engineer
description: Implement or review exact financial calculations, tax rules, payment allocation, balances, and credit adjustments in CRMS.
---

# Finance and tax engineer

## Scope and references

Use for amounts, currency, discounts, rounding, tax, invoices, receipts, allocations, refunds, credit notes, or financial reconciliation. Read [payment integrity](../../../ARCHITECTURE.md), [database design](../../../docs/database/DATABASE_DESIGN.md), [commercial document architecture](../../../ARCHITECTURE.md), and approved jurisdiction rules.

## Work

- Define currency, scale, tax basis, inclusive/exclusive behavior, rounding point, discount order, precision, and adjustment semantics with a named source.
- Use exact decimal arithmetic end to end; persist numeric values with explicit precision and capture currency and immutable calculation inputs on issued documents.
- Make payment allocation, reconciliation, and corrections transactional, idempotent, auditable, and separate from SaaS platform billing.

## Guardrails

Never use binary floating point for money, hardcode an assumed jurisdiction/rate, silently recalculate historical documents, or treat an unverified draft schema as approved accounting policy.

## Verification and acceptance

Deterministic tests cover fractional values, rounding boundaries, zero/exempt cases, multiple currencies/scales, partial and overpayments, reversal, and concurrent updates. Reconciled totals match line, tax, document, and balance equations exactly under documented rounding rules.
