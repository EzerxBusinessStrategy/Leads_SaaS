# Future-only local infrastructure

The root docker-compose.yml is retained only as a possible future local-service template. Do not
run it as part of current development. The current app shells do not require or connect to
PostgreSQL, Redis, or object storage. If an approved future feature needs a service, configure a
non-Docker local or managed connection for that feature.
