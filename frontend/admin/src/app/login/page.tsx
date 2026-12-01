"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { platformDemoSessionKey } from "../../features/platform/demo-session";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(platformDemoSessionKey) === "signed-in") {
      router.replace("/super-admin");
    }
  }, [router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (username === "admin" && password === "1234") {
      sessionStorage.setItem(platformDemoSessionKey, "signed-in");
      router.replace("/super-admin");
      return;
    }
    setHasError(true);
  }

  return (
    <main className="admin-login-page" aria-labelledby="admin-login-title">
      <section className="admin-login-panel" aria-label="CRMS platform admin demo sign-in">
        <aside className="admin-login-context">
          <div className="admin-login-brand" aria-label="CRMS Platform Control">
            <span className="admin-login-mark" aria-hidden="true">
              C
            </span>
            <span>
              <strong>CRMS</strong>
              <small>PLATFORM CONTROL</small>
            </span>
          </div>

          <div className="admin-login-context-copy">
            <p className="admin-login-kicker">OPERATOR WORKSPACE</p>
            <h2>Manage your platform in one place.</h2>
            <p>Review customer workspaces, plans, and platform operations.</p>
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

          <p className="admin-login-context-note">Frontend preview · demo access only</p>
        </aside>

        <div className="admin-login-form-panel">
          <div className="admin-login-form-heading">
            <p className="admin-login-kicker">PLATFORM ADMIN</p>
            <h1 id="admin-login-title">Sign in</h1>
            <p>Enter the demo credentials to open the platform console.</p>
          </div>

          <div className="admin-login-demo-note" role="note">
            <strong>Demo credentials</strong>
            <span>
              Username <code>admin</code> · Password <code>1234</code>
            </span>
          </div>

          <form className="admin-login-form" onSubmit={handleSubmit} noValidate>
            <label htmlFor="admin-username">Username</label>
            <input
              autoComplete="username"
              id="admin-username"
              name="username"
              onChange={(event) => {
                setUsername(event.target.value);
                setHasError(false);
              }}
              placeholder="Enter username"
              required
              type="text"
              value={username}
              aria-invalid={hasError && username !== "admin"}
              aria-describedby={hasError ? "admin-login-error" : undefined}
            />

            <label htmlFor="admin-password">Password</label>
            <div className="admin-login-password-field">
              <input
                autoComplete="current-password"
                id="admin-password"
                name="password"
                onChange={(event) => {
                  setPassword(event.target.value);
                  setHasError(false);
                }}
                placeholder="Enter password"
                required
                type={showPassword ? "text" : "password"}
                value={password}
                aria-invalid={hasError && password !== "1234"}
                aria-describedby={hasError ? "admin-login-error" : undefined}
              />
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="admin-login-password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                type="button"
              >
                {showPassword ? (
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.8 10.8 0 0112 5c5.3 0 9 5.4 9 7a8.9 8.9 0 01-2.2 3.3M6.2 6.2C3.9 7.7 3 10.6 3 12c0 1.6 3.7 7 9 7 1.2 0 2.2-.3 3.2-.8" />
                  </svg>
                ) : (
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M3 12s3-7 9-7 9 7 9 7-3 7-9 7-9-7-9-7z" />
                    <circle cx="12" cy="12" r="2.5" />
                  </svg>
                )}
              </button>
            </div>

            {hasError && (
              <p className="admin-login-error" id="admin-login-error" role="alert">
                Those demo credentials do not match. Try admin and 1234.
              </p>
            )}

            <button className="admin-login-submit" type="submit">
              Sign in · Demo
            </button>
          </form>

          <p className="admin-login-disclaimer">
            This frontend demo does not authenticate users or secure the console.
          </p>
        </div>
      </section>
      <p className="admin-login-footer">CRMS · Enterprise Control Plane</p>
    </main>
  );
}
