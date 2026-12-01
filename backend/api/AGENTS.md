# API-specific instructions

- Keep platform, business, and customization module dependencies explicit; do not reach into
  another domain's private persistence code.
- Resolve tenant identity and authorization before opening tenant-scoped persistence work.
- Use the shared validation/contracts packages at request boundaries and document only implemented
  routes in OpenAPI.
- Keep /health limited to process health; add separate dependency readiness checks only when their
  operational semantics are defined.
- Test authorization and cross-tenant denial for every tenant-facing use case as those domains are
  introduced.
