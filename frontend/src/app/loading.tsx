export default function DashboardLoading() {
  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      <div className="mb-10">
        <div className="h-3 w-40 rounded-full bg-surface-container-high animate-pulse mb-4" />
        <div className="h-10 w-72 rounded-2xl bg-surface-container-high animate-pulse mb-3" />
        <div className="h-4 w-96 rounded-full bg-surface-container animate-pulse mb-8" />
        <div className="flex gap-3">
          <div className="h-11 w-36 rounded-xl bg-surface-container-high animate-pulse" />
          <div className="h-11 w-40 rounded-xl bg-surface-container animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-8 bg-surface-container-lowest rounded-3xl p-8 border border-outline-variant/15 h-96 animate-pulse" />
        <div className="md:col-span-4 flex flex-col gap-6">
          <div className="bg-surface-container-lowest rounded-3xl p-6 border border-outline-variant/15 flex-1 animate-pulse" />
          <div className="bg-surface-container-high rounded-3xl h-32 animate-pulse" />
        </div>
        <div className="md:col-span-12 bg-surface-container-lowest rounded-3xl h-48 border border-outline-variant/15 animate-pulse" />
      </div>
    </main>
  );
}
