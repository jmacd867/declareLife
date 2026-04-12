export default function SettingsLoading() {
  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      <div className="mb-10">
        <div className="h-3 w-24 rounded-full bg-surface-container-high animate-pulse mb-3" />
        <div className="h-10 w-36 rounded-2xl bg-surface-container-high animate-pulse mb-2" />
        <div className="h-4 w-64 rounded-full bg-surface-container animate-pulse" />
      </div>
      <div className="max-w-2xl space-y-6">
        <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/20 h-52 animate-pulse" />
        <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/20 h-40 animate-pulse" />
        <div className="bg-surface-container-high rounded-3xl h-32 animate-pulse" />
      </div>
    </main>
  );
}
