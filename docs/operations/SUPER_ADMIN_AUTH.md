# Super Admin authentication setup

The Super Admin signs in through Supabase Auth using an email and password, or an email code when that method is enabled. Email code and password are alternative single-factor sign-in methods; email code is not multi-factor authentication. The bootstrap administrator is identified by `PLATFORM_ADMIN_USER_ID` and is stored as Super Admin in `platform.administrators`. Additional operators can be invited from Administrators & Roles. Invited operators must change the temporary password on first sign-in. Tenant users do not receive platform access.

## Configure Supabase Auth

- Verify ownership of the initial administrator email before bootstrap. The bootstrap script marks that address confirmed; it does not send a confirmation email.
- Configure the Magic Link email template to include `{{ .Token }}` for numeric email codes and configure the Auth site URL and redirect allow-list for email changes.
- Configure secure email change so that the current and new addresses are confirmed as required by the provider. Keep the current address usable until the change is confirmed.
- Configure a production SMTP provider for Auth email. The default Supabase mail service is restricted to project team addresses and is not intended for production. Confirm that your sending domain and recipient are authorized.
- Protect the Supabase project and its secret key; the secret key is used only by the NestJS service and bootstrap script, never by the browser. Configure upstream rate limits and HTTPS before exposing the service.

## Provision one account

Use a secured terminal on a trusted machine. Set these process environment variables privately; do not commit them or paste the values into chat:

- `SUPABASE_URL`: the approved project URL.
- `SUPABASE_PUBLISHABLE_KEY`: the project publishable key, for the API service.
- `SUPABASE_SECRET_KEY`: the project secret key, for the API service and bootstrap script.
- `PLATFORM_ADMIN_EMAIL`: the administrator's verified email address.
- `PLATFORM_ADMIN_INITIAL_PASSWORD`: a unique initial password of at least 12 characters.
- `CONFIRM_PLATFORM_ADMIN_BOOTSTRAP=true`.

For example, in PowerShell from the repository root (enter secrets at the prompts, not in a command):

```powershell
$env:SUPABASE_URL = "https://dsrkpowffwtmfcwelkwa.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY = Read-Host "Supabase publishable key"
$env:SUPABASE_SECRET_KEY = [Net.NetworkCredential]::new("", (Read-Host "Supabase secret key" -AsSecureString)).Password
$env:PLATFORM_ADMIN_EMAIL = Read-Host "Verified administrator email"
$env:PLATFORM_ADMIN_INITIAL_PASSWORD = [Net.NetworkCredential]::new("", (Read-Host "Initial password" -AsSecureString)).Password
$env:CONFIRM_PLATFORM_ADMIN_BOOTSTRAP = "true"
node backend/api/scripts/bootstrap-platform-admin.mjs
Remove-Item Env:PLATFORM_ADMIN_INITIAL_PASSWORD, Env:CONFIRM_PLATFORM_ADMIN_BOOTSTRAP
$env:PLATFORM_ADMIN_USER_ID = Read-Host "User ID printed by bootstrap"
corepack pnpm --filter @crms/api dev
```

The script only creates a new Auth user; if the address is already registered it fails and does not change that user. It prints the ID required by the API. The initial account starts with OTP sign-in disabled. The bootstrap command writes to the configured Supabase project; check the URL and intended account before running it. Start the admin frontend in another terminal with `corepack pnpm --filter @crms/admin dev`. The API terminal contains the secret key; close it when finished.

Do not run the script against an existing account to reset a password or grant access. Existing identities require a separately reviewed administrator provisioning procedure.

Start the NestJS API with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `PLATFORM_ADMIN_USER_ID` in its environment. The Next.js admin server forwards its auth requests to `CRMS_API_INTERNAL_URL` (defaults to `http://127.0.0.1:4000`). Both servers must be running. Open the Super Admin login and sign in using the initial password. In the profile menu, open Account security to change the password or request an email change. Enter the current password to enable or disable email code sign-in.

This is an initial single-administrator implementation. The API checks the configured user ID, trusted Auth app metadata, and authentication method for its account endpoints. Every future platform business endpoint must independently enforce platform authorization. Auth system configuration, SMTP delivery, account creation and deployed access have not been verified by repository static checks.

The API also loads an optional git-ignored `backend/api/.env` without overriding existing process variables. To trust the Windows system certificate store in addition to Node’s standard trust store, set `CRMS_USE_SYSTEM_CA=true` in that file. This retains TLS certificate verification. The usage worker loads the same file and applies the same certificate setting before calling Supabase.
