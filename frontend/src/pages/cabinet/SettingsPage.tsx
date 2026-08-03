import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api, ApiError } from "../../api/client";
import type { ServiceOut, TimeOffOut, WorkingHoursOut } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { Button } from "../../components/ui/Button";
import { Empty } from "../../components/ui/Empty";
import { Input } from "../../components/ui/Input";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { minutesToHHMM } from "../../lib/format";

const WEEKDAYS_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export default function SettingsPage() {
  const { profile, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [services, setServices] = useState<ServiceOut[] | null>(null);
  const [schedule, setSchedule] = useState<WorkingHoursOut[] | null>(null);
  const [timeOff, setTimeOff] = useState<TimeOffOut[] | null>(null);
  const [newOffDate, setNewOffDate] = useState("");
  const [newSvc, setNewSvc] = useState({ name: "", duration_min: "60", price_rub: "" });
  const [editId, setEditId] = useState<number | null>(null);
  const [editSvc, setEditSvc] = useState({ name: "", duration_min: "", price_rub: "" });
  const [tgLink, setTgLink] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<ServiceOut[]>("/me/services"),
      api<WorkingHoursOut[]>("/me/schedule"),
      api<TimeOffOut[]>("/me/time-off"),
    ])
      .then(([sv, sch, off]) => {
        if (cancelled) return;
        setServices(sv);
        setSchedule(sch);
        setTimeOff(off);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
        toast("Не удалось загрузить настройки", "error");
      });
    if (!profile?.telegram_connected) {
      api<{ url: string }>("/me/telegram-link")
        .then((r) => { if (!cancelled) setTgLink(r.url); })
        .catch(() => {});
    }
    return () => { cancelled = true; };
  }, [profile?.telegram_connected, toast]);

  const publicUrl = `${window.location.origin}/${profile?.slug}`;

  async function removeTimeOff(id: number) {
    try {
      await api(`/me/time-off/${id}`, { method: "DELETE" });
      setTimeOff((xs) => (xs ?? []).filter((x) => x.id !== id));
      toast("Выходной удалён");
    } catch {
      toast("Не удалось удалить выходной", "error");
    }
  }

  async function addTimeOff(e: React.FormEvent) {
    e.preventDefault();
    if (!newOffDate) return;
    try {
      const created = await api<TimeOffOut>("/me/time-off", { body: { date: newOffDate } });
      setTimeOff((xs) => [...(xs ?? []), created]);
      setNewOffDate("");
      toast("Выходной добавлен");
    } catch {
      toast("Не удалось добавить выходной", "error");
    }
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await api<ServiceOut>("/me/services", {
        body: {
          name: newSvc.name,
          duration_min: Number(newSvc.duration_min),
          price_rub: Number(newSvc.price_rub),
        },
      });
      setServices((xs) => [...(xs ?? []), created]);
      setNewSvc({ name: "", duration_min: "60", price_rub: "" });
      toast("Услуга добавлена");
    } catch {
      toast("Не удалось добавить услугу", "error");
    }
  }

  async function saveService(id: number) {
    try {
      const updated = await api<ServiceOut>(`/me/services/${id}`, {
        method: "PATCH",
        body: {
          name: editSvc.name,
          duration_min: Number(editSvc.duration_min),
          price_rub: Number(editSvc.price_rub),
        },
      });
      setServices((xs) => (xs ?? []).map((x) => (x.id === id ? updated : x)));
      setEditId(null);
      toast("Услуга обновлена");
    } catch {
      toast("Не удалось обновить услугу", "error");
    }
  }

  async function removeService(id: number) {
    try {
      await api(`/me/services/${id}`, { method: "DELETE" });
      setServices((xs) => (xs ?? []).filter((x) => x.id !== id));
      toast("Услуга удалена");
    } catch (err) {
      if (err instanceof ApiError && err.detail === "service_has_bookings") {
        toast("По услуге есть записи, удалить нельзя", "error");
      } else {
        toast("Не удалось удалить услугу", "error");
      }
    }
  }

  if (loadError) {
    return <Empty text="Не удалось загрузить настройки" />;
  }

  if (!services || !schedule || !timeOff) {
    return <Skeleton rows={4} />;
  }

  return (
    <div>
      <h1 className="font-tenor text-2xl mb-6">Настройки</h1>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">Ссылка</h2>
        <p className="break-all mb-3">{publicUrl}</p>
        <Button variant="ghost" onClick={() => {
          navigator.clipboard.writeText(publicUrl)
            .then(() => toast("Скопировано"))
            .catch(() => toast("Не удалось скопировать", "error"));
        }}>
          Скопировать
        </Button>
      </section>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">Услуги</h2>
        {services.map((s) => (
          editId === s.id ? (
            <form key={s.id} onSubmit={(e) => { e.preventDefault(); saveService(s.id); }}
                  className="py-2 flex gap-2 items-end flex-wrap">
              <Input label="Название" value={editSvc.name}
                     onChange={(e) => setEditSvc({ ...editSvc, name: e.target.value })} />
              <Input label="Мин" type="number" value={editSvc.duration_min}
                     onChange={(e) => setEditSvc({ ...editSvc, duration_min: e.target.value })} />
              <Input label="Цена ₽" type="number" value={editSvc.price_rub}
                     onChange={(e) => setEditSvc({ ...editSvc, price_rub: e.target.value })} />
              <Button type="submit" variant="ghost">Сохранить</Button>
              <Button type="button" variant="ghost" onClick={() => setEditId(null)}>Отмена</Button>
            </form>
          ) : (
            <div key={s.id} className="py-2 flex justify-between items-center">
              <span>{s.name}</span>
              <span className="text-secondary flex items-center gap-3">
                {s.duration_min} мин · {s.price_rub} ₽
                <button className="text-accent text-sm" onClick={() => {
                  setEditId(s.id);
                  setEditSvc({ name: s.name, duration_min: String(s.duration_min), price_rub: String(s.price_rub) });
                }}>
                  Изменить
                </button>
                <button aria-label={`Удалить услугу ${s.name}`} className="text-terra"
                        onClick={() => removeService(s.id)}>
                  ✕
                </button>
              </span>
            </div>
          )
        ))}
        {editId === null && (
          <form onSubmit={addService} className="flex gap-2 mt-2 items-end flex-wrap">
            <Input label="Название" value={newSvc.name}
                   onChange={(e) => setNewSvc({ ...newSvc, name: e.target.value })} />
            <Input label="Мин" type="number" value={newSvc.duration_min}
                   onChange={(e) => setNewSvc({ ...newSvc, duration_min: e.target.value })} />
            <Input label="Цена ₽" type="number" value={newSvc.price_rub}
                   onChange={(e) => setNewSvc({ ...newSvc, price_rub: e.target.value })} />
            <Button type="submit" variant="ghost" disabled={!newSvc.name || !newSvc.price_rub}>
              Добавить
            </Button>
          </form>
        )}
      </section>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">Расписание</h2>
        {schedule.map((w) => (
          <div key={w.id} className="py-1 text-sm">
            {WEEKDAYS_SHORT[w.weekday]} {minutesToHHMM(w.start_min)}–{minutesToHHMM(w.end_min)}
          </div>
        ))}
        <h3 className="text-[13px] text-secondary mt-4 mb-2">Выходные</h3>
        {timeOff.map((o) => (
          <div key={o.id} className="py-1 flex justify-between items-center text-sm">
            <span>
              {o.date}
              {o.reason ? <span className="text-secondary"> · {o.reason}</span> : null}
            </span>
            <button
              aria-label={`Удалить выходной ${o.date}`}
              className="text-terra"
              onClick={() => removeTimeOff(o.id)}
            >
              ✕
            </button>
          </div>
        ))}
        <form onSubmit={addTimeOff} className="flex gap-2 mt-2">
          <Input label="Дата" type="date" value={newOffDate}
                 onChange={(e) => setNewOffDate(e.target.value)} />
          <Button type="submit" variant="ghost" className="self-end">Добавить</Button>
        </form>
      </section>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">Уведомления</h2>
        {profile?.telegram_connected ? (
          <p className="text-sm">Бот подключён. Уведомления о заявках приходят в Telegram.</p>
        ) : (
          <div className="text-sm space-y-2">
            <p className="text-secondary">Бот не подключён.</p>
            {tgLink && (
              <a href={tgLink} target="_blank" rel="noreferrer" className="text-accent">
                Подключить бота
              </a>
            )}
            <p className="text-secondary">Клиенты подключают бота по кнопке после записи.</p>
          </div>
        )}
      </section>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">
          Согласия и документы
        </h2>
        <Link to="/privacy" className="text-accent text-sm">Политика конфиденциальности (v1)</Link>
      </section>

      <div className="py-6">
        <Button
          variant="danger-ghost"
          onClick={() => {
            logout();
            navigate("/login", { replace: true });
          }}
        >
          Выйти
        </Button>
      </div>
    </div>
  );
}
