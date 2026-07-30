import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

import { api } from "../../api/client";
import type { BookingOut } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import type { CabinetOutletContext } from "./CabinetLayout";
import { BookingCard } from "../../components/ui/BookingCard";
import { Button } from "../../components/ui/Button";
import { Empty } from "../../components/ui/Empty";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { toApiDate } from "../../lib/format";

export default function RequestsPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const { refreshPending } = useOutletContext<CabinetOutletContext>();
  const [bookings, setBookings] = useState<BookingOut[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    api<BookingOut[]>(`/me/bookings?status=pending&date_from=${toApiDate(new Date())}`)
      .then((xs) => { if (!cancelled) setBookings(xs); })
      .catch(() => {
        if (cancelled) return;
        setBookings([]);
        toast("Не удалось загрузить заявки", "error");
      });
    return () => { cancelled = true; };
  }, [toast]);

  useEffect(() => load(), [load]);

  async function act(b: BookingOut, action: "confirm" | "cancel") {
    setBusyId(b.id);
    try {
      await api(`/me/bookings/${b.id}/${action}`, { method: "POST" });
      toast(action === "confirm" ? "Запись подтверждена, клиент уведомлён" : "Заявка отклонена");
      setBookings((xs) => (xs ?? []).filter((x) => x.id !== b.id));
      refreshPending();
    } catch {
      toast("Не удалось. Обновите список.", "error");
      load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1 className="font-tenor text-2xl mb-4">Заявки</h1>
      {bookings === null ? (
        <Skeleton rows={3} />
      ) : bookings.length === 0 ? (
        <Empty text="Новых заявок нет" />
      ) : (
        bookings.map((b) => (
          <BookingCard
            key={b.id}
            booking={b}
            tz={profile?.timezone ?? "Europe/Moscow"}
            actions={
              <>
                <Button loading={busyId === b.id} onClick={() => act(b, "confirm")}>
                  Подтвердить
                </Button>
                <Button variant="danger-ghost" disabled={busyId === b.id} onClick={() => act(b, "cancel")}>
                  Отклонить
                </Button>
              </>
            }
          />
        ))
      )}
    </div>
  );
}
