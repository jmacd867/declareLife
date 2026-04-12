export default function ManifestLoading() {
  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      <div className="mb-8">
        <div className="h-3 w-48 rounded-full bg-surface-container-high animate-pulse mb-3" />
        <div className="h-10 w-56 rounded-2xl bg-surface-container-high animate-pulse mb-2" />
        <div className="h-4 w-80 rounded-full bg-surface-container animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:h-[calc(100vh-14rem)]">
        <div className="flex flex-col gap-2">
          <div className="h-3 w-12 rounded-full bg-surface-container-high animate-pulse mb-2" />
          <div className="h-72 md:flex-1 rounded-3xl bg-surface-container-lowest border border-outline-variant/15 animate-pulse" />
        </div>
        <div className="flex flex-col gap-2">
          <div className="h-3 w-32 rounded-full bg-surface-container-high animate-pulse mb-2" />
          <div className="h-72 md:flex-1 rounded-3xl bg-surface-container-lowest border border-outline-variant/15 animate-pulse" />
        </div>
      </div>
    </main>
  );
}
