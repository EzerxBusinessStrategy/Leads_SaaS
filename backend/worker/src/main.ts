import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { backupCollectSlot, parseBackupCollectJob } from "./backup-collect-slot.js";
import {
  defaultUsageIntervalMinutes,
  parseUsageCollectJob,
  readUsageInterval,
  usageCollectSlot,
} from "./usage-collect-slot.js";

const envFiles = [
  fileURLToPath(new URL("../.env", import.meta.url)),
  fileURLToPath(new URL("../../api/.env", import.meta.url)),
  fileURLToPath(new URL("../../../.env", import.meta.url)),
];
for (const envFile of envFiles) {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}
if (process.env.CRMS_USE_SYSTEM_CA === "true") {
  setDefaultCACertificates([...getCACertificates("default"), ...getCACertificates("system")]);
}

const pollMs = 15_000;
const clientOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
let backupStoreWarningLogged = false;

function admin() {
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Worker database is not configured.");
  return createClient(url, secret, clientOptions);
}

async function tick() {
  const client = admin();
  await collectScheduledBackup(client);
  const interval = await client.rpc("platform_get_usage_interval");
  const slot = usageCollectSlot(new Date(), interval.error ? defaultUsageIntervalMinutes : readUsageInterval(interval.data));
  const queued = await client.rpc("platform_enqueue_usage_collect", { slot });
  if (queued.error) throw new Error("Unable to enqueue the usage collection job.");

  const claimed = await client.rpc("platform_claim_usage_job");
  if (claimed.error) throw new Error("Unable to claim a usage collection job.");
  if (claimed.data == null) return;

  const job = parseUsageCollectJob(claimed.data);
  if (!job) {
    const claimedId =
      claimed.data && typeof claimed.data === "object" && "id" in claimed.data && typeof claimed.data.id === "string"
        ? claimed.data.id
        : null;
    if (claimedId) await client.rpc("platform_fail_usage_job", { job_id: claimedId, error_text: "invalid_job" });
    throw new Error("Claimed usage job payload is invalid.");
  }

  const collected = await client.rpc("platform_collect_tenant_usage");
  if (collected.error) {
    await client.rpc("platform_fail_usage_job", {
      job_id: job.id,
      error_text: "usage_collection_failed",
    });
    throw new Error("Usage collection failed.");
  }

  const completed = await client.rpc("platform_complete_usage_job", { job_id: job.id });
  if (completed.error) throw new Error("Usage collection finished, but the job could not be marked complete.");

  const collectedCount =
    collected.data && typeof collected.data === "object" && "collected" in collected.data
      ? collected.data.collected
      : "unknown";
  console.info(`Collected usage for slot ${job.slot}. Tenants: ${String(collectedCount)}.`);
}

async function loop() {
  try {
    await tick();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Usage worker tick failed.");
  }
}

async function collectScheduledBackup(client: SupabaseClient) {
  const slot = backupCollectSlot();
  const queued = await client.rpc("platform_enqueue_backup_job", { slot });
  if (queued.error) {
    if (!backupStoreWarningLogged) {
      console.error("Scheduled platform backups are unavailable until migration 0018 is applied.");
      backupStoreWarningLogged = true;
    }
    return;
  }
  const job = parseBackupCollectJob(queued.data);
  if (!job || job.status === "Succeeded") return;

  const snapshot = await collectWorkerBackupSnapshot(client);
  if (!snapshot) {
    await client.rpc("platform_upsert_backup_job", {
      payload: {
        id: job.id,
        kind: "backup",
        backup: "Scheduled platform backup",
        scope: "Platform catalog",
        status: "Failed",
        severity: "severe",
        retentionDays: 30,
        recovery: "Unavailable",
        source: "Scheduled worker snapshot",
        issue: "The scheduled backup could not read live platform records.",
        actor: "Usage worker",
        scheduledSlot: slot,
      },
    });
    return;
  }

  const body = JSON.stringify(snapshot);
  await client.rpc("platform_upsert_backup_job", {
    payload: {
      id: job.id,
      kind: "backup",
      backup: "Scheduled platform backup",
      scope: "Platform catalog",
      status: "Succeeded",
      severity: "healthy",
      retentionDays: 30,
      recovery: "Not verified",
      checksum: createHash("sha256").update(body).digest("hex"),
      sizeBytes: Buffer.byteLength(body, "utf8"),
      source: "Scheduled worker snapshot",
      issue: "None",
      actor: "Usage worker",
      scheduledSlot: slot,
      artifact: snapshot,
    },
  });
  console.info(`Stored scheduled platform backup for slot ${slot}.`);
}

async function collectWorkerBackupSnapshot(client: SupabaseClient) {
  const [tenants, plans, usage, buckets] = await Promise.all([
    client.rpc("platform_list_tenants"),
    client.rpc("platform_list_plans"),
    client.rpc("platform_list_tenant_usage"),
    client.storage.listBuckets(),
  ]);
  if (tenants.error || plans.error || usage.error || buckets.error) return null;
  return {
    collectedAt: new Date().toISOString(),
    tenants: Array.isArray(tenants.data) ? tenants.data : [],
    plans: Array.isArray(plans.data) ? plans.data : [],
    usage: Array.isArray(usage.data) ? usage.data : [],
    buckets: (buckets.data ?? []).map((bucket) => ({
      id: bucket.id,
      name: bucket.name,
      public: bucket.public === true,
    })),
  };
}

console.info("CRMS usage worker started. Storage is collected on the interval saved in Platform Settings (default every 45 minutes IST) from Supabase jobs. Scheduled platform backups run after 02:00 IST when migration 0018 is applied.");
await loop();
setInterval(() => {
  void loop();
}, pollMs);
