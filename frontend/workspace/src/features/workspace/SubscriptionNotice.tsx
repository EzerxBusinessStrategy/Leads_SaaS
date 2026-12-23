import { supportLine, workspaceNotices, type WorkspaceState } from "./workspace-state";

export function SubscriptionNotices({ state }: { state: WorkspaceState }) {
  const notices = workspaceNotices(state);
  if (!notices.length) return null;
  return (
    <div className="subscription-notices">
      {notices.map((notice) => (
        <div key={notice.id} className={`subscription-notice subscription-notice-${notice.tone}`} role="status">
          <strong>{notice.title}</strong>
          <span>{notice.body}</span>
        </div>
      ))}
    </div>
  );
}

export function BlockedWorkspace({ state, onLogOut }: { state: WorkspaceState; onLogOut: () => void }) {
  return (
    <main className="status-screen">
      <div className="status-card">
        <span className="brand-mark">C</span>
        <h1>This workspace is suspended</h1>
        <p>Access to company records is paused for the {state.planName} subscription.</p>
        <p>{supportLine(state)}</p>
        <button className="primary-button" type="button" onClick={onLogOut}>
          Sign out
        </button>
      </div>
    </main>
  );
}
