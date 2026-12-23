import { randomBytes, scrypt } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
const localEnv = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(localEnv)) process.loadEnvFile(localEnv);

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const email = (process.env.TENANT_ADMIN_SEED_EMAIL ?? "tenant@ezerx.in").trim().toLowerCase();
const password = process.env.TENANT_ADMIN_SEED_PASSWORD ?? "";
const createdBy = process.env.PLATFORM_ADMIN_USER_ID;

if (process.env.NODE_ENV === "production") {
  throw new Error("Development tenant administrator seeds cannot run when NODE_ENV=production.");
}
if (!url || !secret || !createdBy) {
  throw new Error("SUPABASE_URL, SUPABASE_SECRET_KEY, and PLATFORM_ADMIN_USER_ID are required.");
}
if (!password || password.length < 8) {
  throw new Error("TENANT_ADMIN_SEED_PASSWORD is required.");
}
if (process.env.CONFIRM_TENANT_ADMIN_SEED !== "true") {
  throw new Error("Set CONFIRM_TENANT_ADMIN_SEED=true after reviewing the target project.");
}

function hashPassword(value) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => {
    scrypt(value, salt, 32, { N: 16384, r: 8, p: 1 }, (error, derived) => {
      if (error) reject(error);
      else resolve(`scrypt$16384$8$1$${salt.toString("base64url")}$${derived.toString("base64url")}`);
    });
  });
}

const admin = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

const passwordHash = await hashPassword(password);
const existing = await admin.schema("platform").from("tenant_admins").select("id, tenant_id").eq("email", email).maybeSingle();
if (existing.error) throw existing.error;

if (existing.data?.id) {
  const updated = await admin.rpc("tenant_admin_set_password", {
    admin_id: existing.data.id,
    password_hash: passwordHash,
  });
  if (updated.error || updated.data !== true) throw updated.error ?? new Error("Unable to update the seed password hash.");
  console.info("Updated the development tenant administrator password hash.");
  process.exit(0);
}

const plan = await admin.schema("platform").from("plans").select("name, monthly_amount_minor").eq("name", "Growth").eq("active", true).maybeSingle();
if (plan.error || !plan.data) throw plan.error ?? new Error("Growth plan is unavailable.");

const tenant = await admin
  .schema("platform")
  .from("tenants")
  .insert({
    name: "EzeRx",
    slug: "ezerx",
    plan_name: "Growth",
    owner_name: "Tenant Admin",
    owner_email: email,
    created_by: createdBy,
    monthly_amount_minor: plan.data.monthly_amount_minor,
    renewal_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  })
  .select("id")
  .single();
if (tenant.error || !tenant.data) throw tenant.error ?? new Error("Unable to create the seed tenant.");

const inserted = await admin.schema("platform").from("tenant_admins").insert({
  tenant_id: tenant.data.id,
  name: "Tenant Admin",
  email,
  must_change_password: false,
  password_hash: passwordHash,
});
if (inserted.error) throw inserted.error;

console.info("Created the development tenant administrator login.");
