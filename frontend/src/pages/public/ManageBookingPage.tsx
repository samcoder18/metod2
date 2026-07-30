import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { api, ApiError } from "../../api/client";
import type { ManageBookingOut } from "../../api/types";
import { StatusBadge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Empty } from "../../components/ui/Empty";
import { Skeleton } from "../../components/ui/Skeleton";
import { fmtDateTime } from "../../lib/format";

export default function ManageBookingPage() {
  const { token = "" } = useParams();
  const [booking, setBooking] = useState<ManageBookingOut | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<ManageBookingOut>(`/public/booking/${token}`, { auth: false })
      .then((b) => { if (!cancelled) setBooking(b); })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setLoadError(true);
      });
    return () => { cancelled = true; };
  }, [token]);

  async function cancel() {
    setError(null);
    setBusy(true);
    try {
      setBooking(
        await api<ManageBookingOut>(`/public/booking/${token}/cancel`, {
          method: "POST",
          auth: false,
        }),
      );
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409
          ? "Запись уже неактивна."
          : "Не удалось отменить. Попробуйте ещё раз.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <main className="min-h-screen max-w-xl mx-auto px-4">
        <Empty text="Запись не найдена" />
      </main>
    );
  }
  if (loadError) {
    return (
      <main className="min-h-screen max-w-xl mx-auto px-4">
        <Empty text="Не удалось загрузить запись. Обновите страницу." />
      </main>
    );
  }
  if (!booking) {
    return (
      <main className="min-h-screen max-w-xl mx-auto px-4 py-12">
        <Skeleton rows={3} />
      </main>
    );
  }

  const active = booking.status === "pending" || booking.status === "confirmed";
  return (
    <main className="min-h-screen max-w-xl mx-auto px-4 py-12">
      <h1 className="font-tenor text-3xl mb-6">{booking.practice_name ?? "Запись"}</h1>
      <div className="border-b border-border py-4 flex items-baseline justify-between">
        <div>
          <div className="text-lg">{booking.service_name}</div>
          {/* MVP: таймзона не возвращается API, предполагаем Europe/Moscow */}
          <div className="text-secondary">{fmtDateTime(booking.starts_at, "Europe/Moscow")}</div>
          <div className="text-sm text-secondary mt-1">{booking.client_name}</div>
        </div>
        <StatusBadge status={booking.status as never} />
      </div>
      {error && <p role="alert" className="text-terra text-sm mt-4">{error}</p>}
      {active && (
        <Button variant="danger-ghost" loading={busy} onClick={cancel} className="mt-8">
          Отменить запись
        </Button>
      )}
    </main>
  );
}
