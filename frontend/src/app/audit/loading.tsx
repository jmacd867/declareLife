export default function AuditLoading() {
  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      <div className="mb-8">
        <div className="h-3 w-36 rounded-full bg-surface-container-high animate-pulse mb-3" />
        <div className="h-10 w-44 rounded-2xl bg-surface-container-high animate-pulse mb-2" />
        <div className="h-4 w-72 rounded-full bg-surface-container animate-pulse" />
      </div>
      <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/15 shadow-ambient overflow-hidden">
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-6 px-6 py-4 border-b border-surface-container last:border-0"
          >
            <div className="h-3 w-24 rounded-full bg-surface-container-high animate-pulse" />
            <div className="h-5 w-20 rounded-full bg-surface-container-high animate-pulse" />
            <div className="h-3 flex-1 rounded-full bg-surface-container animate-pulse" />
            <div className="h-3 w-16 rounded-full bg-surface-container animate-pulse" />
          </div>
        ))}
      </div>
    </main>
  );
}
