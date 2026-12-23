"use client";

import { useEffect, useState, type FormEvent } from "react";

type Account = { email: string; pendingEmail: string | null; otpEnabled: boolean; mustChangePassword?: boolean; role?: string | null };
type Feedback = { type: "success" | "error"; message: string };

export function AccountSecurity() {
  const [account, setAccount] = useState<Account | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [otpEnabled, setOtpEnabled] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/platform-auth/me", { cache: "no-store" });
    if (response.status === 401) { window.location.assign("/login"); return; }
    if (!response.ok) throw new Error("Unable to load account settings.");
    const data: Account = await response.json();
    setAccount(data);
    setOtpEnabled(data.otpEnabled);
  }

  useEffect(() => {
    void load()
      .catch(() => setFeedback({ type: "error", message: "Unable to load account settings. Refresh the page to try again." }))
      .finally(() => setLoading(false));
  }, []);

  async function update(event: FormEvent<HTMLFormElement>, change: Record<string, unknown>) {
    event.preventDefault();
    if (change.newPassword && newPassword !== confirmPassword) {
      setFeedback({ type: "error", message: "The new passwords do not match." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/platform-auth/settings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: currentPassword, ...change }),
      });
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        setFeedback({ type: "error", message: result.message ?? "Unable to update settings." });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNewEmail("");
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      try {
        await load();
        setFeedback({ type: "success", message: result.message ?? "Settings updated." });
      } catch {
        setFeedback({ type: "success", message: "Your change was saved. Refresh the page to see the latest settings." });
      }
    } catch {
      setFeedback({ type: "error", message: "Unable to update settings. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  const unavailable = loading || !account || busy;
  const passwordMismatch = Boolean(confirmPassword && newPassword !== confirmPassword);

  return (
    <main className="page-content">
      <div className="page-heading">
        <div><div className="eyebrow">ADMINISTRATION</div><h1>Account security</h1><p>Manage your sign-in details and email code access.</p></div>
      </div>
      <section className="panel account-security" aria-label="Account security settings">
        <div className="account-security-identity">
          <span className="account-security-avatar" aria-hidden="true">{account?.email?.charAt(0).toUpperCase() || "A"}</span>
          <div><span className="account-security-caption">Signed in as</span><strong>{loading ? "Loading account…" : account?.email ?? "Account unavailable"}</strong></div>
          {account && <span className={`account-security-status ${account.otpEnabled ? "is-enabled" : ""}`}><span aria-hidden="true" />Email code {account.otpEnabled ? "on" : "off"}</span>}
        </div>

        {account?.mustChangePassword && <div className="account-security-feedback is-error" role="alert">Change the temporary password before using the rest of the console.</div>}
        {feedback && <div className={`account-security-feedback is-${feedback.type}`} role={feedback.type === "error" ? "alert" : "status"}>{feedback.message}</div>}

        <div className="account-security-verification">
          <div><h2>Confirm your identity</h2><p>Enter your current password before saving a change.</p></div>
          <div className="account-security-field">
            <label htmlFor="account-current-password">Current password</label>
            <div className="account-security-password">
              <input id="account-current-password" type={showCurrentPassword ? "text" : "password"} autoComplete="current-password" value={currentPassword} disabled={unavailable} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Enter current password" />
              <button type="button" onClick={() => setShowCurrentPassword(!showCurrentPassword)} aria-label={showCurrentPassword ? "Hide current password" : "Show current password"} aria-pressed={showCurrentPassword}>{showCurrentPassword ? "Hide" : "Show"}</button>
            </div>
          </div>
        </div>

        <div className="account-security-section">
          <div className="account-security-section-heading"><h2>Password</h2><p>Use at least 12 characters for your new password.</p></div>
          <form className="account-security-form" onSubmit={(event) => void update(event, { newPassword })}>
            <div className="account-security-input-grid">
              <div className="account-security-field"><label htmlFor="account-new-password">New password</label><div className="account-security-password"><input id="account-new-password" type={showNewPassword ? "text" : "password"} autoComplete="new-password" minLength={12} required disabled={unavailable} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Enter new password" /><button type="button" onClick={() => setShowNewPassword(!showNewPassword)} aria-label={showNewPassword ? "Hide new passwords" : "Show new passwords"} aria-pressed={showNewPassword}>{showNewPassword ? "Hide" : "Show"}</button></div></div>
              <div className="account-security-field"><label htmlFor="account-confirm-password">Confirm new password</label><input id="account-confirm-password" type={showNewPassword ? "text" : "password"} autoComplete="new-password" minLength={12} required disabled={unavailable} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Re-enter new password" aria-invalid={passwordMismatch} aria-describedby={passwordMismatch ? "account-password-mismatch" : undefined} />{passwordMismatch && <span className="account-security-error" id="account-password-mismatch">Passwords do not match.</span>}</div>
            </div>
            <div className="account-security-actions"><button className="secondary-button" type="submit" disabled={unavailable || !currentPassword || !newPassword || !confirmPassword || passwordMismatch}>{busy ? "Saving…" : "Change password"}</button></div>
          </form>
        </div>

        <div className="account-security-section">
          <div className="account-security-section-heading"><h2>Email address</h2><p>Your sign-in email changes after confirmation.</p></div>
          <form className="account-security-form" onSubmit={(event) => void update(event, { newEmail })}>
            <div className="account-security-field"><label htmlFor="account-new-email">New email address</label><input id="account-new-email" type="email" autoComplete="email" required disabled={unavailable} value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="name@company.com" /></div>
            {account?.pendingEmail && <p className="account-security-pending">Confirmation pending for <strong>{account.pendingEmail}</strong>.</p>}
            <div className="account-security-actions"><button className="secondary-button" type="submit" disabled={unavailable || !currentPassword || !newEmail}>{busy ? "Saving…" : "Change email"}</button></div>
          </form>
        </div>

        <div className="account-security-section">
          <div className="account-security-section-heading"><h2>Email code sign-in</h2><p>Allow sign-in with a code sent to your account email.</p></div>
          <form className="account-security-form" onSubmit={(event) => void update(event, { enabled: otpEnabled })}>
            <div className="account-security-otp">
              <div><strong>Allow email code sign-in</strong><p>{otpEnabled ? "Email code sign-in is selected." : "Email code sign-in is not selected."}</p></div>
              <label className="account-security-switch"><input type="checkbox" role="switch" aria-label="Allow email code sign-in" checked={otpEnabled} disabled={unavailable} onChange={(event) => setOtpEnabled(event.target.checked)} /><span aria-hidden="true" /></label>
            </div>
            <p className="account-security-hint">Email code is an alternative to your password. Email delivery must be configured in Supabase.</p>
            <div className="account-security-actions">{account && otpEnabled !== account.otpEnabled && <span className="account-security-unsaved">Unsaved change</span>}<button className="secondary-button" type="submit" disabled={unavailable || !currentPassword || !account || otpEnabled === account.otpEnabled}>{busy ? "Saving…" : "Save preference"}</button></div>
          </form>
        </div>
      </section>
    </main>
  );
}
