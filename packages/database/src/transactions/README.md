# Transaction utilities

Transaction helpers will own connection checkout, begin/commit/rollback, and tenant context
lifetime. Do not run tenant queries on a different connection from the one carrying verified
context.
