"use client";

import { useEffect, useState } from "react";
import { fetchDashboardSummary, type DashboardSummary } from "./dashboard-api";

type DashboardSummaryState = {
  summary: DashboardSummary | null;
  loading: boolean;
  error: string;
};

const refetchDebounceMs = 250;

/**
 * Loads the tenant dashboard read model from the API. Every figure comes from the backend; the
 * previous summary stays visible while a new filter set loads so the page does not flash empty.
 */
export function useDashboardSummary(query: string | null, refreshKey: number): DashboardSummaryState {
  const [state, setState] = useState<DashboardSummaryState>({ summary: null, loading: true, error: "" });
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
    if (query === null) return;
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: "" }));
    const timer = window.setTimeout(() => {
      fetchDashboardSummary(query, controller.signal)
        .then((summary) => setState({ summary, loading: false, error: "" }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setState((current) => ({
            ...current,
            loading: false,
            error: error instanceof Error ? error.message : "The dashboard is unavailable.",
          }));
        });
    }, refetchDebounceMs);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, refreshKey, focusTick]);

  return state;
}
