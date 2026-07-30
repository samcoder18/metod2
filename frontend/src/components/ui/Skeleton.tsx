export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-4" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-12 bg-raised rounded-control animate-pulse" />
      ))}
    </div>
  );
}

export function BookingListSkeleton() {
  return (
    <div data-testid="booking-list-skeleton" aria-busy="true" className="py-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="py-3 border-b border-border flex items-center gap-3">
          <div className="h-4 w-12 bg-raised rounded-control animate-pulse" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 bg-raised rounded-control animate-pulse" />
            <div className="h-3 w-1/2 bg-raised rounded-control animate-pulse" />
          </div>
          <div className="h-5 w-16 bg-raised rounded-full animate-pulse" />
        </div>
      ))}
    </div>
  );
}

export function ClientListSkeleton() {
  return (
    <div data-testid="client-list-skeleton" aria-busy="true" className="py-2 space-y-2">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="p-4 bg-surface border border-border rounded-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-raised animate-pulse" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/2 bg-raised rounded-control animate-pulse" />
            <div className="h-3 w-1/3 bg-raised rounded-control animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}
