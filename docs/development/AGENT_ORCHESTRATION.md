# Agent Orchestration

## Default coordinator

The primary Codex session is the default coordinator. Use the master-orchestrator role only for substantial planning or consolidation when explicitly useful. Do not create recursive orchestration loops. The configured cap is six concurrently open spawned-agent threads; use fewer when possible.

## Workflow

1. Translate the request into in-scope deliverables, constraints, evidence gaps, and acceptance checks.
2. Read root and relevant scoped AGENTS.md files, architecture docs, current implementation, and selected skill instructions.
3. Route work using [AGENT_TASK_ROUTING.md](AGENT_TASK_ROUTING.md). Choose the minimum relevant specialists.
4. Set a named owner and exact file/path boundaries for each implementation stream. Separate reviewers from implementers.
5. Identify API, schema, UX, and data contracts. Agree on contracts before dependent work starts.
6. Parallelize only independent research, design, or implementation. Serialize changes to shared files and dependent contracts.
7. Integrate results, run relevant checks, address critical findings, and re-run affected checks.
8. Report files changed, commands run, pass/fail/unexecuted results, evidence gaps, and unresolved risks.

## Ownership and dependencies

- One active writer owns a file or bounded path at a time. Reviewers are read-only unless given a separate remediation assignment.
- Assign package ownership to its domain; cross-package contracts need an explicit coordinator-approved owner.
- Database migrations, API contracts, and shared UI contracts are dependencies: agree on them before parallel frontend/backend consumers proceed.
- Preserve uncommitted user changes and keep work inside the assigned scope.
- Do not activate every role for routine changes. Do not delegate a small isolated edit without a concrete benefit.

## Review gates

| Work | Required independent review |
| --- | --- |
| Frontend | UI/UX review, shared design system review when applicable, Visual Quality Auditor, and functional checks |
| Backend/API | QA, Multi-tenancy & Security review for trust or permission paths, and API contract validation |
| Database/migrations | Database Integrity Reviewer, Multi-tenancy & Security Engineer, Solution Architect, and migration rehearsal in an isolated development database |
| Financial behavior | Exact calculation fixtures, transaction integrity verification, and independent QA |
| SaaS platform | Subscription entitlement, company isolation, and Super Admin authorization verification |
| Integrations/jobs | Retry and idempotency QA, tenant isolation, and security review for credentials or webhooks |
| Deployment/infrastructure | Solution Architect review for topology changes and explicit authorization for production or destructive operations |

Critical unresolved defects block completion. Reviewers must return evidence and findings; they must not approve based on compilation or source inspection where runtime/browser evidence is required.

## Delegation handoff

Each assignment states the objective, acceptance criteria, owned paths, read-only or write scope, dependencies, relevant skills, required checks, and reporting format. The coordinator consolidates agent reports, resolves overlapping proposals, and remains accountable for final acceptance.
