export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-4" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-12 bg-raised rounded-sm animate-pulse" />
      ))}
    </div>
  );
}
