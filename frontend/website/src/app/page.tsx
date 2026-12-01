export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-20">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--color-accent)]">
        Commercial revenue management
      </p>
      <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
        A configurable workspace for the full customer lifecycle.
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-8 text-[var(--color-muted)]">
        Public website foundation. Product information, pricing, registration, and onboarding are
        planned; no account or subscription flow is implemented yet.
      </p>
    </main>
  );
}
