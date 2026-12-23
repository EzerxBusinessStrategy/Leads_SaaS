"use client";

import { useEffect, useState } from "react";
import { fetchTenantReport, type ReportSection, type TenantReport } from "./reports-api";

type ReportState = {
  report: TenantReport | null;
  loading: boolean;
  error: string;
};

export function useTenantReport(section: ReportSection, refreshKey: number): ReportState {
  const [state, setState] = useState<ReportState>({ report: null, loading: true, error: "" });
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setFocusTick((tick) => tick + 1);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: "" }));
    fetchTenantReport(section, controller.signal)
      .then((report) => setState({ report, loading: false, error: "" }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          report: current.report,
          loading: false,
          error: error instanceof Error ? error.message : "This report is unavailable.",
        }));
      });
    return () => controller.abort();
  }, [section, refreshKey, focusTick]);

  return state;
}
