# Agent Task Routing

Choose the smallest group that covers the task and its required independent reviews.

| Task | Primary agents | Review or additional agents |
| --- | --- | --- |
| Project architecture or package boundaries | saas-solution-architect | postgresql-database-architect and multi-tenancy-security-engineer when their boundaries change |
| Requirements or existing portal parity | product-business-analyst | crm-workflow-specialist or commercial-finance-specialist for domain rules |
| UI/UX design | enterprise-uiux-director | design-system-architect; visual-quality-auditor after implementation |
| Design system or tenant themes | design-system-architect | enterprise-uiux-director and visual-quality-auditor |
| Frontend development | frontend-engineer | enterprise-uiux-director, design-system-architect where relevant, visual-quality-auditor, qa-testing-engineer |
| Backend development | backend-engineer | qa-testing-engineer, multi-tenancy-security-engineer, relevant domain specialist |
| Database development or migration | postgresql-database-architect | multi-tenancy-security-engineer, saas-solution-architect, qa-testing-engineer |
| Authentication and authorization | backend-engineer | multi-tenancy-security-engineer; frontend-engineer only for permission-aware presentation |
| Multi-tenancy or RLS | multi-tenancy-security-engineer | postgresql-database-architect, backend-engineer, qa-testing-engineer |
| Super Admin, onboarding, plans, or subscriptions | saas-platform-engineer | multi-tenancy-security-engineer and qa-testing-engineer |
| CRM, leads, orders, or fulfillment | crm-workflow-specialist | product-business-analyst, backend-engineer, frontend-engineer, qa-testing-engineer as needed |
| Finance, quotations, invoices, or tax | commercial-finance-specialist | postgresql-database-architect, backend-engineer, qa-testing-engineer |
| Workflow automation, queues, or integrations | integration-automation-engineer | crm-workflow-specialist or saas-platform-engineer, qa-testing-engineer, security reviewer |
| Bug fixing | master-orchestrator only for cross-cutting work; otherwise the owning domain engineer | code-quality-reviewer and the focused QA, security, or visual reviewer |
| Security review | multi-tenancy-security-engineer | owning domain engineer for remediation; independent QA after the fix |
| Visual quality review | visual-quality-auditor | enterprise-uiux-director; frontend engineer only on separate remediation assignment |
| Deployment, CI/CD, or reliability | devops-reliability-engineer | saas-solution-architect; relevant database/security reviewer |

Do not start all listed roles automatically. Route based on the changed behavior and the actual code paths; the coordinator may narrow these combinations when a review gate does not apply.
