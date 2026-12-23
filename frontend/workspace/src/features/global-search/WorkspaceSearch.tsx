"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { TenantApiError } from "../workspace/tenant-api";
import {
  fetchWorkspaceSearch,
  groupWorkspaceSearchHits,
  workspaceSearchDebounceMs,
  type WorkspaceSearchHit,
} from "./workspace-search-api";

type WorkspaceSearchProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (href: string) => void;
};

export function WorkspaceSearch({ inputRef, open, onOpenChange, onNavigate }: WorkspaceSearchProps) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [message, setMessage] = useState("");
  const [results, setResults] = useState<WorkspaceSearchHit[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), workspaceSearchDebounceMs);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!debounced) {
      setResults([]);
      setStatus("idle");
      setMessage("");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    setMessage("");
    fetchWorkspaceSearch(debounced, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        setResults(payload.results);
        setActiveIndex(0);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResults([]);
        setStatus("error");
        setMessage(error instanceof TenantApiError ? error.message : "Workspace search is unavailable.");
      });
    return () => controller.abort();
  }, [debounced]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [onOpenChange]);

  const groups = groupWorkspaceSearchHits(results);
  const flat = groups.flatMap((group) => group.items);
  const showPanel = open && query.trim().length > 0;

  const choose = (hit: WorkspaceSearchHit) => {
    setQuery("");
    setDebounced("");
    setResults([]);
    onOpenChange(false);
    onNavigate(hit.href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setQuery("");
      onOpenChange(false);
      return;
    }
    if (!showPanel || flat.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % flat.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + flat.length) % flat.length);
    } else if (event.key === "Enter") {
      const hit = flat[activeIndex];
      if (hit) {
        event.preventDefault();
        choose(hit);
      }
    }
  };

  return (
    <div className="global-search-wrap" ref={wrapRef}>
      <label
        className="global-search"
        onClick={() => {
          onOpenChange(true);
          inputRef.current?.focus();
        }}
      >
        <span aria-hidden="true">⌕</span>
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            onOpenChange(true);
          }}
          onFocus={() => onOpenChange(true)}
          onKeyDown={onKeyDown}
          placeholder="Search workspace"
          aria-label="Search workspace"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={showPanel}
          role="combobox"
        />
        <kbd>⌘ K</kbd>
      </label>
      {showPanel && (
        <div className="search-results" id={listId} role="listbox" aria-label="Search results">
          {query.trim() !== debounced || status === "loading" ? (
            <p>Searching…</p>
          ) : status === "error" ? (
            <p>{message}</p>
          ) : flat.length === 0 ? (
            <p>No matching pages, settings or records.</p>
          ) : (
            groups.map((group) => (
              <section key={group.kind} className="search-results-group">
                <h3>{group.label}</h3>
                {group.items.map((hit) => {
                  const index = flat.indexOf(hit);
                  return (
                    <button
                      key={`${hit.kind}-${hit.href}-${hit.code}-${hit.title}`}
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      className={index === activeIndex ? "is-active" : undefined}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(hit)}
                    >
                      <span className="search-result-icon">{(hit.code || hit.title).slice(0, 1)}</span>
                      <span>
                        <strong>{hit.title}</strong>
                        <small>
                          {[hit.code, hit.subtitle].filter(Boolean).join(" · ")}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
}
