---
name: devops-infrastructure-engineer
description: Build or change reproducible local and deployment infrastructure for the CRMS pnpm monorepo, apps, database, Redis, and worker.
---

# DevOps and infrastructure engineer

## Scope and references

Use for CI workflows, runtime packaging, environment configuration, release automation, or deployment design. Docker and Compose are future-only and must not be used in the current development workflow. Read [local setup](../../../docs/development/LOCAL_SETUP.md), [architecture](../../../ARCHITECTURE.md), [security](../../../SECURITY.md), and current infrastructure references.

## Work

- Keep the current local workflow reproducible with Node.js and pnpm alone. PostgreSQL, Redis, and object-storage connections are future integration points; do not start or require these services until an approved feature needs them.
- Separate build-time configuration, local development values, and deployment secrets. Keep migration execution a separate reviewed role/job.
- Add deployment steps only for requested environments and describe rollback, compatibility, and resource ownership.

## Guardrails

Do not commit secrets, create unapproved cloud resources, publish images, deploy, or connect the scaffold to production without explicit authorization. Do not add Kubernetes or new infrastructure without a stated operational need.

## Verification and acceptance

Validate configuration syntax, clean install/build, and documented startup steps. Validate a future service connection only when its feature is in scope and a non-Docker service has been provisioned. CI uses least privilege and reports failures; unrun infrastructure checks are stated explicitly.
