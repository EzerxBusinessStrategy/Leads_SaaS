"use client";

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type LoginBranding = {
  productName: string;
  accentColor: string;
  loginHeadline: string;
  loginMessage: string;
  logoDataUrl: string | null;
};

function readBranding(value: unknown): LoginBranding | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.productName !== "string" || typeof row.accentColor !== "string") return null;
  if (!/^#[0-9a-fA-F]{6}$/.test(row.accentColor)) return null;
  return {
    productName: row.productName,
    accentColor: row.accentColor,
    loginHeadline: typeof row.loginHeadline === "string" ? row.loginHeadline : "",
    loginMessage: typeof row.loginMessage === "string" ? row.loginMessage : "",
    logoDataUrl: typeof row.logoDataUrl === "string" && row.logoDataUrl.startsWith("data:image/") ? row.logoDataUrl : null,
  };
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [method, setMethod] = useState<"password" | "otp">("password");
  const [codeSent, setCodeSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [branding, setBranding] = useState<LoginBranding | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/platform/public-branding", { cache: "no-store" })
      .then((response) => response.json() as Promise<unknown>)
      .then((body) => {
        if (!cancelled) setBranding(readBranding(body));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const action = method === "password" ? "password" : codeSent ? "otp-verify" : "otp-request";
    try {
      const response = await fetch(`/api/platform-auth/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, ...(method === "password" ? { password } : codeSent ? { token: code } : {}) }),
      });
      const result: { message?: string } = await response.json();
      if (!response.ok) { setMessage(result.message ?? "Sign-in failed. Please try again."); return; }
      if (action === "otp-request") { setCodeSent(true); setMessage(result.message ?? "Check your email."); return; }
      router.replace("/super-admin");
      router.refresh();
    } catch { setMessage("Authentication service is unavailable. Please try again."); }
    finally { setBusy(false); }
  }

  return (
    <main
      className="admin-login-page"
      aria-labelledby="admin-login-title"
      style={branding ? ({ "--login-accent": branding.accentColor } as CSSProperties) : undefined}
    >
      <section className="admin-login-panel" aria-label="CRMS platform admin sign-in">
        <aside className="admin-login-context">
          <div className="admin-login-brand" aria-label={`${branding?.productName ?? "CRMS"} Platform Control`}>
            <span className="admin-login-mark" aria-hidden="true">
              {branding?.logoDataUrl ? <img src={branding.logoDataUrl} alt="" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /> : (branding?.productName ?? "CRMS").charAt(0).toUpperCase()}
            </span>
            <span>
              <strong>{branding?.productName ?? "CRMS"}</strong>
              <small>PLATFORM CONTROL</small>
            </span>
          </div>

          <div className="admin-login-context-copy">
            <p className="admin-login-kicker">OPERATOR WORKSPACE</p>
            <h2>{branding?.loginHeadline || "Manage your platform in one place."}</h2>
            <p>{branding?.loginMessage || "Review customer workspaces, plans, and platform operations."}</p>
          </div>

          <ol className="admin-login-steps" aria-label="Platform administration areas">
            <li>
              <span>01</span>
              <div>
                <strong>Companies</strong>
                <small>Set up and manage workspaces</small>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <strong>Plans</strong>
                <small>Choose the features each plan includes</small>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <strong>Platform operations</strong>
                <small>Manage platform-level controls</small>
              </div>
            </li>
          </ol>
        </aside>

        <div className="admin-login-form-panel">
          <div className="admin-login-form-heading">
            <p className="admin-login-kicker">PLATFORM ADMIN</p>
            <h1 id="admin-login-title">Sign in</h1>
            <p>Sign in to manage your platform.</p>
          </div>
          <div className="auth-methods" role="group" aria-label="Sign-in method">
            <button type="button" className={method === "password" ? "auth-method-active" : ""} onClick={() => { setMethod("password"); setMessage(""); }}>Password</button>
            <button type="button" className={method === "otp" ? "auth-method-active" : ""} onClick={() => { setMethod("otp"); setCodeSent(false); setMessage(""); }}>Email code</button>
          </div>
          <form className="admin-login-form" onSubmit={handleSubmit}>
            <label htmlFor="admin-email">Email</label>
            <input autoComplete="username" id="admin-email" type="email" required value={email} onChange={(event) => { setEmail(event.target.value); setCodeSent(false); }} placeholder="Enter your email" />
            {method === "password" ? <>
              <label htmlFor="admin-password">Password</label>
              <div className="admin-login-password-field">
                <input autoComplete="current-password" id="admin-password" type={showPassword ? "text" : "password"} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />
                <button aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="admin-login-password-toggle" onClick={() => setShowPassword(!showPassword)} type="button">{showPassword ? "Hide" : "Show"}</button>
              </div>
            </> : codeSent ? <>
              <label htmlFor="admin-code">Email code</label>
              <input autoComplete="one-time-code" id="admin-code" inputMode="numeric" required value={code} onChange={(event) => setCode(event.target.value)} placeholder="Enter the code" />
            </> : <p className="admin-login-disclaimer">Email code sign-in must be enabled in your account settings.</p>}
            {message && <p className="admin-login-error" role="status">{message}</p>}
            <button className="admin-login-submit" disabled={busy} type="submit">{busy ? "Please wait?" : method === "password" ? "Sign in" : codeSent ? "Verify and sign in" : "Send code"}</button>
          </form>
        </div>
      </section>
      <p className="admin-login-footer">CRMS · Enterprise Control Plane</p>
    </main>
  );
}
