export default function ScheduleLoading() {
  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      <div className="mb-8">
        <div className="h-3 w-24 rounded-full bg-surface-container-high animate-pulse mb-3" />
        <div className="h-10 w-48 rounded-2xl bg-surface-container-high animate-pulse mb-2" />
        <div className="h-4 w-64 rounded-full bg-surface-container animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="bg-surface-container-lowest rounded-3xl border border-outline-variant/15 p-4 animate-pulse min-h-[160px]"
          />
        ))}
      </div>
    </main>
  );
}
