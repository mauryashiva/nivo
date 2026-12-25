export default function Loading() {
  return (
    <main className="wrap pt-8" aria-busy="true">
      <div className="h-12 bg-soft rounded-xl" />
      <div className="h-80 mt-9 bg-soft rounded-xl animate-pulse" />
      <p className="muted text-center mt-6">Loading Nivo…</p>
    </main>
  );
}
