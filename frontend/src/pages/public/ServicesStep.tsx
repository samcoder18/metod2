import { useState } from "react";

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
  const [openId, setOpenId] = useState<number | null>(null);

  if (services.length === 0) {
    return <Empty text="Запись временно недоступна" />;
  }
  return (
    <div>
      {services.map((s) => (
        <div key={s.id} className="border-b border-border">
          <button
            type="button"
            onClick={() => onSelect(s)}
            className="w-full py-4 flex items-baseline justify-between text-left group"
          >
            <span>
              <span className="block">{s.name}</span>
              <span className="text-sm text-secondary">{s.duration_min} мин</span>
            </span>
            <span className="text-secondary group-hover:text-accent transition-colors">
              {fmtPrice(s.price_rub)}
            </span>
          </button>
          {s.description && (
            <>
              <button
                type="button"
                onClick={() => setOpenId(openId === s.id ? null : s.id)}
                className="text-xs text-secondary hover:text-accent transition-colors pb-3"
              >
                {openId === s.id ? "свернуть" : "подробнее"}
              </button>
              {openId === s.id && (
                <p className="text-sm text-secondary pb-4">{s.description}</p>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
