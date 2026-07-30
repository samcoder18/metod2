const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

export function CalendarStrip({
  startDate,
  days = 14,
  selected,
  disabledDates,
  onSelect,
}: {
  startDate: Date;
  days?: number;
  selected: Date;
  disabledDates?: Set<string>; // YYYY-MM-DD
  onSelect: (d: Date) => void;
}) {
  const today = new Date();
  const items = Array.from({ length: days }, (_, i) => {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    return d;
  });
  return (
    <div className="flex gap-1 overflow-x-auto pb-2">
      {items.map((d) => {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const isSelected = sameDay(d, selected);
        const isDisabled = disabledDates?.has(key) ?? false;
        return (
          <button
            key={key}
            type="button"
            disabled={isDisabled}
            onClick={() => onSelect(d)}
            className={`flex-shrink-0 w-12 py-2 text-center border-b-2 transition-colors
              ${isDisabled ? "text-secondary/40 border-transparent"
                : isSelected ? "border-accent" : "border-transparent text-secondary"}`}
          >
            <div className="text-[11px] uppercase">{WEEKDAYS[(d.getDay() + 6) % 7]}</div>
            <div className="font-medium">
              {d.getDate()}
              {sameDay(d, today) && <span className="text-accent"> ·</span>}
            </div>
          </button>
        );
      })}
    </div>
  );
}
