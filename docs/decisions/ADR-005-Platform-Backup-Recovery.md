# ADR-005: logical platform backups for Super Admin recovery

- Status: Accepted for current Backup & Recovery
- Date: 2026-12-16

## Context

Super Admin Backup & Recovery previously showed fictional snapshot rows and “Live data not connected.” Hosted point-in-time recovery status is not available from the current database credentials. The console still needs live recovery evidence, searchable backup history, verification, download, and a safe recovery path.

## Decision

Collect live recovery scopes from existing platform RPCs, Auth, and object storage. Store logical platform catalog snapshots as Super Admin backup jobs. Migration `0018` is applied on hosted project `dsrkpowffwtmfcwelkwa`, so jobs persist in `platform.backup_jobs` and the worker stores one scheduled snapshot after 02:00 IST.

Verification recomputes the snapshot checksum and compares live counts. Restore drills compare a snapshot with live counts and do not write production data. A production restore request requires the confirmation word `RESTORE` and is recorded as blocked until a reviewed restore window is approved.

## Consequences

The Backup & Recovery page can show live inventory without inventing provider snapshots. Hosted PITR remains a warning because it is not readable with the current credentials. Artifacts contain platform catalog metadata only, not tenant business records, passwords, or tokens.
