import { Link } from "react-router-dom";

import type { BookingCreatedOut } from "../../api/types";
import { Button } from "../../components/ui/Button";
import { fmtDateTime } from "../../lib/format";

const BOT = import.meta.env.VITE_TELEGRAM_BOT_USERNAME ?? "booking_platform_dev_bot";

export function SuccessStep({
  booking,
  tz,
}: {
  booking: BookingCreatedOut;
  tz: string;
}) {
  const when = fmtDateTime(booking.starts_at, tz);

  // Длительности услуги в BookingCreatedOut нет — считаем конец = start + 60 мин.
  const durationMin = 60;

  function downloadIcs() {
    const start = new Date(booking.starts_at);
    const end = new Date(start.getTime() + durationMin * 60_000);
    const fmtUtc = (d: Date) =>
      `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}T${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}${String(d.getUTCSeconds()).padStart(2, "0")}Z`;
    // RFC 5545: экранируем \, ; , и переводы строк в текстовых полях.
    const esc = (s: string) =>
      s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//booking-platform//RU",
      "BEGIN:VEVENT",
      `UID:${booking.manage_token}@booking-platform`,
      `DTSTAMP:${fmtUtc(new Date())}`,
      `DTSTART:${fmtUtc(start)}`,
      `DTEND:${fmtUtc(end)}`,
      `SUMMARY:${esc(booking.service_name)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zapis.ics";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="py-8">
      <p className="font-cormorant italic text-4xl mb-4">Ждём вас</p>
      <p className="text-secondary mb-2">
        {booking.service_name}, {when}
      </p>
      <p className="text-sm text-secondary mb-8">
        Мастер подтвердит запись, придёт сообщение.
      </p>
      <a
        href={`https://t.me/${BOT}?start=b_${booking.manage_token}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 h-12 px-5 border border-border
          rounded-sm text-foreground hover:border-accent transition-colors"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M21.9 4.6c.2-1.1-.8-1.9-1.8-1.5L2.9 9.1c-1.1.4-1.1 2 0 2.4l4.4 1.4 1.7 5.3c.3 1 1.5 1.3 2.3.5l2.4-2.4 4.6 3.4c.9.7 2.2.2 2.5-.9l3-14.2zM8.7 12.4l8.7-5.5c.2-.1.4.2.2.3l-7.1 6.4-.3 2.6-1.5-3.8z"/>
        </svg>
        Получать напоминания в Telegram
      </a>
      <p className="text-[13px] text-secondary mt-2">Напомним за сутки и за 2 часа.</p>
      <div className="mt-4">
        <Button variant="ghost" onClick={downloadIcs}>Добавить в календарь</Button>
      </div>
      <div className="mt-12">
        <Link to={`/booking/${booking.manage_token}`} className="text-terra text-sm">
          Отменить запись
        </Link>
      </div>
    </div>
  );
}
