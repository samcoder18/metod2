import type { BookingOut } from "../../api/types";
import { fmtTime } from "../../lib/format";
import { StatusBadge } from "./Badge";

export function BookingCard({
  booking,
  tz,
  onClick,
  actions,
}: {
  booking: BookingOut;
  tz: string;
  onClick?: (b: BookingOut) => void;
  actions?: React.ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-baseline gap-3">
        <span className="font-semibold w-12">{fmtTime(booking.starts_at, tz)}</span>
        <div className="flex-1 min-w-0">
          <div className="truncate">{booking.client.name}</div>
          <div className="text-sm text-secondary truncate">{booking.service.name}</div>
        </div>
        <StatusBadge status={booking.status} />
      </div>
      {actions && <div className="mt-2 flex gap-2">{actions}</div>}
    </>
  );

  if (!onClick) {
    return <div className="py-3 border-b border-border">{body}</div>;
  }
  return (
    <button
      type="button"
      onClick={() => onClick(booking)}
      className="w-full text-left py-3 border-b border-border transition-colors
        hover:bg-raised/60 active:scale-[0.99]
        focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
    >
      {body}
    </button>
  );
}
