# Tenant context foundation

Verified tenant context must be set transaction-locally on the same PostgreSQL connection used for
tenant queries. No context helper is implemented until authentication and transaction contracts
are defined.
