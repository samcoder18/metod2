import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";

import { api, ApiError } from "../../api/client";
import type { BookingOut, FreeWindowsOut } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { BookingCard } from "../../components/ui/BookingCard";
import { BottomSheet } from "../../components/ui/BottomSheet";
import { Button } from "../../components/ui/Button";
import { Empty } from "../../components/ui/Empty";
import { BookingListSkeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { CalendarStrip } from "../../components/ui/CalendarStrip";
import { PlusIcon } from "../../components/ui/icons";
import { fmtTime, toApiDate } from "../../lib/format";
import { NewBookingSheet } from "./NewBookingSheet";

function mondayOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export default function CalendarPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const tz = profile?.timezone ?? "Europe/Moscow";
  const [mode, setMode] = useState<"day" | "week">("day");
  const [date, setDate] = useState(new Date());
  const [bookings, setBookings] = useState<BookingOut[] | null>(null);
  const [windows, setWindows] = useState<[string, string][]>([]);
  const [selected, setSelected] = useState<BookingOut | null>(null);
  const [doneMode, setDoneMode] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [noteFlag, setNoteFlag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newOpen, setNewOpen] = useState(false);

  const load = useCallback(() => {
    setBookings(null);
    setWindows([]);
    const from = mode === "day" ? date : mondayOf(date);
    const to = new Date(from);
    to.setDate(to.getDate() + (mode === "day" ? 0 : 6));
    let cancelled = false;
    api<BookingOut[]>(`/me/bookings?date_from=${toApiDate(from)}&date_to=${toApiDate(to)}`)
      .then((xs) => { if (!cancelled) setBookings(xs); })
      .catch(() => {
        if (cancelled) return;
        setBookings([]);
        toast("Не удалось загрузить записи", "error");
      });
    if (mode === "day") {
      api<FreeWindowsOut>(`/me/free-windows?date=${toApiDate(date)}`)
        .then((r) => { if (!cancelled) setWindows(r.windows); })
        .catch(() => { if (!cancelled) setWindows([]); });
    }
    return () => { cancelled = true; };
  }, [mode, date, toast]);

  useEffect(() => load(), [load]);

  async function action(id: number, act: string, body?: unknown) {
    setBusy(true);
    try {
      await api(`/me/bookings/${id}/${act}`, { method: "POST", body });
      toast("Готово");
      setSelected(null);
      setDoneMode(false);
      setNoteText("");
      setNoteFlag(false);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.detail : "Ошибка", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="font-tenor text-2xl">Календарь</h1>
        <div className="flex border-b border-border">
          {(["day", "week"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-2 text-sm border-b-2 -mb-px
                ${mode === m ? "border-accent" : "border-transparent text-secondary"}`}
            >
              {m === "day" ? "День" : "Неделя"}
            </button>
          ))}
        </div>
      </div>
      {mode === "day" && (
        <CalendarStrip startDate={new Date()} selected={date} onSelect={setDate} />
      )}
      {bookings === null ? (
        <BookingListSkeleton />
      ) : mode === "day" ? (
        <div>
          <motion.div
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
          >
            {bookings.map((b) => (
              <motion.div
                key={b.id}
                variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
                transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
              >
                <BookingCard booking={b} tz={tz} onClick={setSelected} />
              </motion.div>
            ))}
          </motion.div>
          {mode === "day" && windows.length > 0 && (
            <p className="text-sm text-secondary py-3">
              Свободно {windows.map(([s, e]) => `${s}–${e}`).join(" · ")}
            </p>
          )}
          {bookings.length === 0 && (
            <Empty
              text="Записей нет"
              actionLabel="Создать запись"
              onAction={() => setNewOpen(true)}
            />
          )}
        </div>
      ) : (
        <WeekView date={date} bookings={bookings} tz={tz} onSelect={setSelected} />
      )}

      <button
        type="button"
        aria-label="Новая запись"
        onClick={() => setNewOpen(true)}
        className="fixed bottom-20 md:bottom-6 right-4 w-14 h-14 rounded-full bg-accent
          text-on-accent z-30 flex items-center justify-center shadow-glow
          transition-transform active:scale-95"
      >
        <PlusIcon className="w-6 h-6" />
      </button>
      <NewBookingSheet
        open={newOpen}
        slug={profile?.slug ?? ""}
        onClose={() => setNewOpen(false)}
        onCreated={load}
      />

      <BottomSheet
        open={selected !== null}
        onClose={() => { setSelected(null); setDoneMode(false); }}
        title={selected ? `${fmtTime(selected.starts_at, tz)} · ${selected.client.name}` : ""}
      >
        {selected && (
          <div className="space-y-4">
            <div className="text-secondary">
              {selected.service.name} · {selected.service.duration_min} мин
            </div>
            <a href={`tel:${selected.client.phone}`} className="text-accent block">
              {selected.client.phone}
            </a>
            {!doneMode ? (
              <div className="space-y-2">
                {selected.status === "pending" && (
                  <Button loading={busy} className="w-full"
                          onClick={() => action(selected.id, "confirm")}>
                    Подтвердить
                  </Button>
                )}
                {selected.status === "confirmed" && (
                  <>
                    <Button className="w-full" onClick={() => setDoneMode(true)}>
                      Завершить сеанс
                    </Button>
                    <Button variant="ghost" loading={busy} className="w-full"
                            onClick={() => action(selected.id, "no_show")}>
                      Не пришёл
                    </Button>
                  </>
                )}
                {(selected.status === "pending" || selected.status === "confirmed") && (
                  <Button variant="danger-ghost" loading={busy} className="w-full"
                          onClick={() => action(selected.id, "cancel")}>
                    Отменить запись
                  </Button>
                )}
              </div>
            ) : (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  action(selected.id, "done", {
                    text: noteText || undefined,
                    flags: noteFlag ? ["contraindication"] : [],
                  });
                }}
              >
                <label htmlFor="note" className="block text-[13px] text-secondary">Заметка</label>
                <textarea
                  id="note"
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="w-full px-3 py-2 bg-surface border border-border rounded-sm
                    focus:outline-none focus:border-accent"
                />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={noteFlag}
                    onChange={(e) => setNoteFlag(e.target.checked)}
                    className="w-4 h-4 accent-[#C9A24B]"
                    aria-label="Противопоказания"
                  />
                  Противопоказания
                </label>
                <Button type="submit" loading={busy} className="w-full">Сохранить</Button>
              </form>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

const STATUS_DOT: Record<string, string> = {
  pending: "bg-accent",
  confirmed: "bg-sage",
  done: "bg-secondary",
  cancelled: "bg-cancelled",
  no_show: "bg-terra",
};

function WeekView({
  date,
  bookings,
  tz,
  onSelect,
}: {
  date: Date;
  bookings: BookingOut[];
  tz: string;
  onSelect: (b: BookingOut) => void;
}) {
  const monday = mondayOf(date);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return d;
  });
  const byDay = new Map<string, BookingOut[]>();
  for (const b of bookings) {
    const local = new Intl.DateTimeFormat("sv-SE", { timeZone: tz }).format(new Date(b.starts_at));
    byDay.set(local, [...(byDay.get(local) ?? []), b]);
  }
  return (
    <div className="grid grid-cols-7 gap-1 text-xs">
      {days.map((d) => {
        const key = toApiDate(d);
        return (
          <div key={key} className="min-h-24">
            <div className="text-secondary mb-1">{d.getDate()}</div>
            {(byDay.get(key) ?? []).map((b) => (
              <button
                key={b.id}
                onClick={() => onSelect(b)}
                className="flex items-center gap-1 w-full text-left px-1 py-0.5 mb-0.5 bg-raised rounded-sm"
              >
                <span
                  data-testid={`status-dot-${b.status}`}
                  className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[b.status] ?? "bg-secondary"}`}
                />
                <span className="truncate">
                  <span>{fmtTime(b.starts_at, tz)}</span> {b.client.name}
                </span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
