export default function Loading() {
  return (
    <main className="wrap space-y-6 py-6" role="status">
      <span className="sr-only">Loading store…</span>
      <div className="skeleton h-12" />
      <div className="skeleton aspect-[2/1] sm:aspect-[3/1]" />
      <div className="products">
        {['a', 'b', 'c', 'd', 'e'].map((key) => (
          <div key={key} className="space-y-3">
            <div className="skeleton aspect-square" />
            <div className="skeleton h-5 w-2/3" />
          </div>
        ))}
      </div>
    </main>
  );
}
