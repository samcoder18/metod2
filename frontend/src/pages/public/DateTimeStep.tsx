import { useEffect, useState } from "react";

import { api } from "../../api/client";
import type { PublicServiceOut, SlotsOut } from "../../api/types";
import { CalendarStrip } from "../../components/ui/CalendarStrip";
import { Skeleton } from "../../components/ui/Skeleton";
import { SlotPill } from "../../components/ui/SlotPill";
import { toApiDate, plural } from "../../lib/format";

export function DateTimeStep({
  slug,
  service,
  date,
  time,
  onDate,
  onTime,
}: {
  slug: string;
  service: PublicServiceOut;
  date: Date;
  time: string | null;
  onDate: (d: Date) => void;
  onTime: (t: string) => void;
}) {
  const [slots, setSlots] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSlots(null);
    api<SlotsOut>(
      `/public/${slug}/slots?date=${toApiDate(date)}&service_id=${service.id}`,
      { auth: false },
    )
      .then((r) => { if (!cancelled) setSlots(r.slots); })
      .catch(() => { if (!cancelled) setSlots([]); }); // ошибка сети → «мест нет» (MVP)
    return () => { cancelled = true; };
  }, [slug, service.id, date]);

  return (
    <div>
      <CalendarStrip startDate={new Date()} selected={date} onSelect={onDate} />
      {slots === null ? (
        <Skeleton rows={2} />
      ) : slots.length === 0 ? (
        <p className="font-cormorant italic text-2xl text-secondary py-8">
          На этот день мест нет
        </p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2 mt-4">
            {slots.map((t) => (
              <SlotPill key={t} time={t} selected={time === t} onSelect={onTime} />
            ))}
          </div>
          {slots.length <= 5 && (
            <p className="text-sm text-accent mt-3">
              Осталось {slots.length} {plural(slots.length, "место", "места", "мест")}
            </p>
          )}
        </>
      )}
    </div>
  );
}
