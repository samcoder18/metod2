export function SlotPill({
  time,
  selected,
  disabled,
  onSelect,
}: {
  time: string;
  selected: boolean;
  disabled?: boolean;
  onSelect: (time: string) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(time)}
      className={`h-11 rounded-full text-sm transition-colors duration-150
        ${selected
          ? "bg-accent text-on-accent"
          : disabled
            ? "text-secondary/40"
            : "border border-border text-foreground hover:border-accent"}`}
    >
      {time}
    </button>
  );
}
