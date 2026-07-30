import type { BookingStatus } from "../../api/types";

export function Badge({
  colorClass,
  children,
}: {
  colorClass: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-[10px] uppercase
        tracking-[0.14em] border border-border ${colorClass}`}
    >
      {children}
    </span>
  );
}

const STATUS_UI: Record<BookingStatus, { label: string; colorClass: string }> = {
  pending: { label: "Заявка", colorClass: "text-accent" },
  confirmed: { label: "Подтверждена", colorClass: "text-sage" },
  done: { label: "Завершена", colorClass: "text-secondary" },
  cancelled: { label: "Отменена", colorClass: "text-cancelled line-through" },
  no_show: { label: "Не пришёл", colorClass: "text-terra" },
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  const s = STATUS_UI[status];
  return <Badge colorClass={s.colorClass}>{s.label}</Badge>;
}
