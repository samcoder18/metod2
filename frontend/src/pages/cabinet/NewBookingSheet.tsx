import { useEffect, useState } from "react";

import { api, ApiError } from "../../api/client";
import type { ClientListOut, ServiceOut, SlotsOut } from "../../api/types";
import { BottomSheet } from "../../components/ui/BottomSheet";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { SlotPill } from "../../components/ui/SlotPill";
import { useToast } from "../../components/ui/Toast";
import { CalendarStrip } from "../../components/ui/CalendarStrip";
import { formatPhone, phoneToApi, toApiDate } from "../../lib/format";

export function NewBookingSheet({
  open,
  slug,
  onClose,
  onCreated,
}: {
  open: boolean;
  slug: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [services, setServices] = useState<ServiceOut[]>([]);
  const [clients, setClients] = useState<ClientListOut[]>([]);
  const [query, setQuery] = useState("");
  const [newClient, setNewClient] = useState(false);
  const [clientId, setClientId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+7 ");
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState(new Date());
  const [slots, setSlots] = useState<string[]>([]);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api<ServiceOut[]>("/me/services")
      .then((xs) => { if (!cancelled) setServices(xs); })
      .catch(() => {}); // список останется пустым, мастер увидит пустую шторку
    api<ClientListOut[]>("/me/clients")
      .then((xs) => { if (!cancelled) setClients(xs); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [open]);

  useEffect(() => {
    if (!open || serviceId === null) return;
    let cancelled = false;
    setTime(null);
    api<SlotsOut>(`/public/${slug}/slots?date=${toApiDate(date)}&service_id=${serviceId}`)
      .then((r) => { if (!cancelled) setSlots(r.slots); })
      .catch(() => { if (!cancelled) setSlots([]); }); // ошибка сети → «мест нет» (как в DateTimeStep)
    return () => { cancelled = true; };
  }, [open, slug, serviceId, date]);

  const filtered = clients.filter((c) =>
    !query || c.name.toLowerCase().includes(query.toLowerCase()) || c.phone.includes(query),
  );

  const ready = serviceId !== null && time !== null && (clientId !== null || (newClient && name && phone.replace(/\D/g, "").length >= 11));

  async function submit() {
    setBusy(true);
    try {
      await api("/me/bookings", {
        body: {
          service_id: serviceId,
          date: toApiDate(date),
          time,
          ...(clientId !== null ? { client_id: clientId } : { name, phone: phoneToApi(phone) }),
        },
      });
      toast("Запись создана");
      onCreated();
      onClose();
    } catch (err) {
      toast(err instanceof ApiError && err.detail === "slot_unavailable"
        ? "Слот уже занят" : "Не удалось создать запись", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Новая запись">
      <div className="space-y-4">
        {newClient ? (
          <div className="space-y-3">
            <Input label="Имя" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Телефон" required type="tel" value={phone}
                   onChange={(e) => setPhone(formatPhone(e.target.value))} />
            <button className="text-sm text-accent" onClick={() => setNewClient(false)}>
              Выбрать из клиентов
            </button>
          </div>
        ) : (
          <div>
            <Input label="Клиент" placeholder="Поиск по имени или телефону"
                   value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="max-h-40 overflow-y-auto mt-1">
              {filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setClientId(c.id)}
                  className={`w-full text-left py-2 border-b border-border
                    ${clientId === c.id ? "text-accent" : ""}`}
                >
                  {c.name} <span className="text-secondary text-sm">{c.phone}</span>
                </button>
              ))}
            </div>
            <button className="text-sm text-accent mt-2" onClick={() => { setNewClient(true); setClientId(null); }}>
              Новый клиент
            </button>
          </div>
        )}
        <div>
          <p className="text-[13px] text-secondary mb-1">Услуга</p>
          {services.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setServiceId(s.id)}
              className={`w-full text-left py-2 border-b border-border
                ${serviceId === s.id ? "text-accent" : ""}`}
            >
              {s.name} <span className="text-secondary text-sm">{s.duration_min} мин</span>
            </button>
          ))}
        </div>
        {serviceId !== null && (
          <>
            <CalendarStrip startDate={new Date()} selected={date} onSelect={setDate} />
            <div className="grid grid-cols-4 gap-2">
              {slots.map((t) => (
                <SlotPill key={t} time={t} selected={time === t} onSelect={setTime} />
              ))}
            </div>
          </>
        )}
        <Button disabled={!ready} loading={busy} onClick={submit} className="w-full">
          Создать запись
        </Button>
      </div>
    </BottomSheet>
  );
}
