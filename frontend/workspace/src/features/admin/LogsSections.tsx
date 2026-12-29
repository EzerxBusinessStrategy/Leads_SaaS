"use client";

import Link from "next/link";

export function LogsSections({ current }: { current: "audit" | "api" }) {
  return (
    <nav className="logs-sections" aria-label="Logs subsections">
      <Link className={current === "audit" ? "current" : ""} href="/admin/logs">
        Audit logs
      </Link>
      <Link className={current === "api" ? "current" : ""} href="/admin/logs/api">
        API logs
      </Link>
    </nav>
  );
}
