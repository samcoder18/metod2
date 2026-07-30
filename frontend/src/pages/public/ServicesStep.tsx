import type { PublicServiceOut } from "../../api/types";
import { fmtPrice } from "../../lib/format";
import { Empty } from "../../components/ui/Empty";

export function ServicesStep({
  services,
  onSelect,
}: {
  services: PublicServiceOut[];
  onSelect: (s: PublicServiceOut) => void;
}) {
  if (services.length === 0) {
    return <Empty text="Запись временно недоступна" />;
  }
  return (
    <div>
      {services.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onSelect(s)}
          className="w-full py-4 flex items-baseline justify-between border-b border-border
            text-left group"
        >
          <span>
            <span className="block">{s.name}</span>
            <span className="text-sm text-secondary">{s.duration_min} мин</span>
          </span>
          <span className="text-secondary group-hover:text-accent transition-colors">
            {fmtPrice(s.price_rub)}
          </span>
        </button>
      ))}
    </div>
  );
}
