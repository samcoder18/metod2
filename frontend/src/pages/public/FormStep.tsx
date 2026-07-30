import { useState } from "react";
import { Link } from "react-router-dom";

import { api, ApiError } from "../../api/client";
import type {
  BookingCreatedOut, PublicServiceOut,
} from "../../api/types";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { formatPhone, phoneToApi, toApiDate } from "../../lib/format";

const ERROR_TEXTS: Record<string, string> = {
  slot_unavailable: "Это время уже занято. Выберите другое.",
  rate_limited: "Слишком много попыток. Попробуйте позже.",
  spam_detected: "Запрос отклонён.",
};

export function FormStep({
  slug,
  service,
  date,
  time,
  onCreated,
}: {
  slug: string;
  service: PublicServiceOut;
  date: Date;
  time: string;
  onCreated: (b: BookingCreatedOut) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+7 ");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot: у людей пустое
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const created = await api<BookingCreatedOut>(`/public/${slug}/bookings`, {
        body: {
          service_id: service.id,
          date: toApiDate(date),
          time,
          name,
          phone: phoneToApi(phone),
          consent_pdn: consent,
          website,
        },
        auth: false,
      });
      onCreated(created);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? (ERROR_TEXTS[err.detail] ?? "Не удалось создать запись. Попробуйте ещё раз.")
          : "Нет соединения. Попробуйте ещё раз.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Input
        label="Имя"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        label="Телефон"
        required
        type="tel"
        inputMode="tel"
        value={phone}
        onChange={(e) => setPhone(formatPhone(e.target.value))}
      />
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden">
        <label>
          Website
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-1 w-4 h-4 accent-[#C9A24B]"
        />
        <span>
          Согласен на обработку персональных данных (
          <Link to="/privacy" className="text-accent underline">политика конфиденциальности</Link>
          )
        </span>
      </label>
      {error && <p className="text-terra text-sm">{error}</p>}
      <Button
        type="submit"
        loading={busy}
        disabled={!consent || !name || phone.replace(/\D/g, "").length < 11}
        className="w-full sticky bottom-4"
      >
        Записаться
      </Button>
    </form>
  );
}
