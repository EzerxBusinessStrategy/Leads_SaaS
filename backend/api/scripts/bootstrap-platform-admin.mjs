import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret, PLATFORM_ADMIN_EMAIL: email, PLATFORM_ADMIN_INITIAL_PASSWORD: password } = process.env;
if (!url || !secret || !email || !password || password.length < 12 || process.env.CONFIRM_PLATFORM_ADMIN_BOOTSTRAP !== "true") {
  throw new Error("Set the Supabase URL, secret key, administrator email, a password of at least 12 characters, and CONFIRM_PLATFORM_ADMIN_BOOTSTRAP=true.");
}
const client = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
const { data, error } = await client.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  app_metadata: { platform_admin: true, platform_otp_enabled: false },
});
if (error || !data.user) throw new Error("Administrator was not created. Check the address and Supabase configuration; existing users are not modified.");
console.log(`Administrator created. Set PLATFORM_ADMIN_USER_ID to: ${data.user.id}`);
