import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { api, ApiError } from "../api/client";
import type { ServiceOut } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";

const TIMEZONES = [
  "Europe/Kaliningrad", "Europe/Moscow", "Europe/Samara", "Asia/Yekaterinburg",
  "Asia/Omsk", "Asia/Novosibirsk", "Asia/Krasnoyarsk", "Asia/Irkutsk",
  "Asia/Yakutsk", "Asia/Vladivostok",
];

const WEEKDAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];

function hhmmToMinutes(v: string): number {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
}

interface DayRow {
  active: boolean;
  start: string;
  end: string;
}

export default function OnboardingPage() {
  const { profile, reload } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState(() => {
    const s = Number(params.get("step") ?? "1");
    return Number.isInteger(s) && s >= 1 && s <= 3 ? s : 1;
  });

  // Шаг 1
  const [practiceName, setPracticeName] = useState(profile?.practice_name ?? "");
  const [slug, setSlug] = useState(profile?.slug ?? "");
  const [timezone, setTimezone] = useState(profile?.timezone ?? "Europe/Moscow");
  const [duration, setDuration] = useState(String(profile?.default_duration_min ?? 60));
  const [buffer, setBuffer] = useState(String(profile?.buffer_min ?? 10));
  const [slugError, setSlugError] = useState<string | null>(null);

  // Шаг 2
  const [services, setServices] = useState<ServiceOut[]>([]);
  const [sName, setSName] = useState("");
  const [sDuration, setSDuration] = useState("");
  const [sPrice, setSPrice] = useState("");
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [serviceBusy, setServiceBusy] = useState(false);

  // Шаг 3
  const [days, setDays] = useState<DayRow[]>(
    WEEKDAYS.map((_, i) => ({ active: i < 5, start: "10:00", end: "20:00" })),
  );
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (step === 2) {
      api<ServiceOut[]>("/me/services")
        .then(setServices)
        .catch(() => setServiceError("Не удалось загрузить услуги"));
    }
  }, [step]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSlugError(null);
    setError(null);
    if (!practiceName.trim()) {
      setError("Укажите название практики");
      return;
    }
    setBusy(true);
    try {
      await api("/me/profile", {
        method: "PATCH",
        body: {
          practice_name: practiceName,
          slug: slug.toLowerCase(),
          timezone,
          default_duration_min: Number(duration),
          buffer_min: Number(buffer),
        },
      });
      await reload();
      setStep(2);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setSlugError("Этот slug занят");
      else if (err instanceof ApiError) setSlugError(err.detail);
      else setSlugError("Нет соединения");
    } finally {
      setBusy(false);
    }
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    setServiceError(null);
    setServiceBusy(true);
    try {
      const s = await api<ServiceOut>("/me/services", {
        body: { name: sName, duration_min: Number(sDuration), price_rub: Number(sPrice) },
      });
      setServices((xs) => [...xs, s]);
      setSName("");
      setSPrice("");
    } catch {
      setServiceError("Не удалось добавить услугу. Попробуйте ещё раз.");
    } finally {
      setServiceBusy(false);
    }
  }

  async function saveSchedule() {
    setError(null);
    setBusy(true);
    try {
      await api("/me/schedule", {
        method: "PUT",
        body: days
          .map((d, weekday) => ({ ...d, weekday }))
          .filter((d) => d.active)
          .map((d) => ({
            weekday: d.weekday,
            start_min: hhmmToMinutes(d.start),
            end_min: hhmmToMinutes(d.end),
          })),
      });
      await reload();
      setDone(true);
    } catch {
      setError("Не удалось сохранить расписание");
    } finally {
      setBusy(false);
    }
  }

  const publicUrl = `${window.location.origin}/${profile?.slug ?? slug}`;

  if (done) {
    return (
      <main className="min-h-screen max-w-[480px] mx-auto px-4 py-12">
        <p className="font-cormorant italic text-3xl mb-4">Запись запущена</p>
        <p className="text-secondary mb-2">Ваша ссылка для клиентов:</p>
        <p className="mb-6 break-all">{publicUrl}</p>
        <div className="flex gap-3">
          <Button variant="ghost" onClick={() => navigator.clipboard.writeText(publicUrl)}>
            Скопировать
          </Button>
          <Button onClick={() => navigate("/app/calendar")}>В кабинет</Button>
        </div>
        <p className="text-[13px] text-secondary mt-6">
          Добавьте кабинет на экран «Домой» — кнопка «Поделиться» в браузере.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen max-w-[480px] mx-auto px-4 py-12">
      <p className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">
        Шаг {step} из 3
      </p>
      <h1 className="font-tenor text-2xl mb-8">Настройка кабинета</h1>

      {step === 1 && (
        <form onSubmit={saveProfile} className="space-y-4">
          <Input label="Название практики" value={practiceName}
                 onChange={(e) => setPracticeName(e.target.value)} />
          <div>
            <Input label="Slug" required pattern="[a-z0-9][a-z0-9-]{1,62}[a-z0-9]"
                   value={slug} error={slugError ?? undefined}
                   onChange={(e) => setSlug(e.target.value.toLowerCase())} />
            <p className="text-[13px] text-secondary mt-1">
              Ваша ссылка: {window.location.origin}/{slug || "slug"}
            </p>
          </div>
          <div>
            <label htmlFor="tz" className="block text-[13px] text-secondary mb-1">Часовой пояс</label>
            <select id="tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}
                    className="w-full h-12 px-3 bg-surface border border-border rounded-sm">
              {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </div>
          <Input label="Длительность сеанса, мин" required type="number" min={5} max={480}
                 value={duration} onChange={(e) => setDuration(e.target.value)} />
          <Input label="Перерыв между сеансами, мин" required type="number" min={0} max={120}
                 value={buffer} onChange={(e) => setBuffer(e.target.value)} />
          {error && <p role="alert" className="text-terra text-sm">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">Далее</Button>
        </form>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <div>
            {services.map((s) => (
              <div key={s.id} className="py-3 border-b border-border flex justify-between">
                <span>{s.name}</span>
                <span className="text-secondary">{s.duration_min} мин · {s.price_rub} ₽</span>
              </div>
            ))}
          </div>
          <form onSubmit={addService} className="space-y-3">
            <Input label="Название" required value={sName} onChange={(e) => setSName(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Длительность, мин" required type="number" min={5} max={480}
                     value={sDuration} onChange={(e) => setSDuration(e.target.value)} />
              <Input label="Цена, ₽" required type="number" min={0}
                     value={sPrice} onChange={(e) => setSPrice(e.target.value)} />
            </div>
            <Button type="submit" variant="ghost" loading={serviceBusy}>+ Добавить услугу</Button>
          </form>
          {serviceError && <p role="alert" className="text-terra text-sm">{serviceError}</p>}
          <Button disabled={services.length === 0} onClick={() => setStep(3)} className="w-full">
            Далее
          </Button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          {days.map((d, i) => (
            <div key={i} className="flex items-center gap-3 py-2 border-b border-border">
              <label className="flex items-center gap-2 w-32">
                <input type="checkbox" checked={d.active}
                       onChange={(e) => setDays((xs) => xs.map((x, j) =>
                         j === i ? { ...x, active: e.target.checked } : x))}
                       className="w-4 h-4 accent-[#C9A24B]" />
                <span className="text-sm">{WEEKDAYS[i]}</span>
              </label>
              {d.active && (
                <>
                  <input type="time" value={d.start} aria-label={`${WEEKDAYS[i]} с`}
                         onChange={(e) => setDays((xs) => xs.map((x, j) =>
                           j === i ? { ...x, start: e.target.value } : x))}
                         className="h-10 px-2 bg-surface border border-border rounded-sm" />
                  <input type="time" value={d.end} aria-label={`${WEEKDAYS[i]} до`}
                         onChange={(e) => setDays((xs) => xs.map((x, j) =>
                           j === i ? { ...x, end: e.target.value } : x))}
                         className="h-10 px-2 bg-surface border border-border rounded-sm" />
                </>
              )}
              {!d.active && <span className="text-sm text-secondary/40">Выходной</span>}
            </div>
          ))}
          {error && <p className="text-terra text-sm">{error}</p>}
          <Button loading={busy} onClick={saveSchedule} className="w-full">
            Запустить запись
          </Button>
        </div>
      )}
    </main>
  );
}
