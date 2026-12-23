# Development seeds

Place synthetic, repeatable SQL seeds here after the baseline business schema is approved. No seed
SQL is defined yet; the seed command reports this and does not create product tables.

The development tenant administrator login is created by
`backend/api/scripts/seed-tenant-admin.mjs`. That script hashes the password before writing
`platform.tenant_admins.password_hash`. It does not store a plaintext password.
