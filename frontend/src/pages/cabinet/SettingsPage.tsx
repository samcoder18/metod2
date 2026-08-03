import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api, apiUpload, ApiError } from "../../api/client";
import type { ReviewOut, ServiceOut, TimeOffOut, WorkingHoursOut } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { Button } from "../../components/ui/Button";
import { Empty } from "../../components/ui/Empty";
import { Input } from "../../components/ui/Input";
import { Skeleton } from "../../components/ui/Skeleton";
import { Textarea } from "../../components/ui/Textarea";
import { useToast } from "../../components/ui/Toast";
import { minutesToHHMM } from "../../lib/format";

const WEEKDAYS_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function hhmmToMinutes(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

export default function SettingsPage() {
  const { profile, logout, reload } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [services, setServices] = useState<ServiceOut[] | null>(null);
  const [schedule, setSchedule] = useState<WorkingHoursOut[] | null>(null);
  const [timeOff, setTimeOff] = useState<TimeOffOut[] | null>(null);
  const [reviews, setReviews] = useState<ReviewOut[] | null>(null);
  const [newOffDate, setNewOffDate] = useState("");
  const [newSvc, setNewSvc] = useState({ name: "", duration_min: "60", price_rub: "", description: "" });
  const [editId, setEditId] = useState<number | null>(null);
  const [editSvc, setEditSvc] = useState({ name: "", duration_min: "", price_rub: "", description: "" });
  const [profileForm, setProfileForm] = useState({ bio: "", city: "", experience_years: "" });
  const [tgLink, setTgLink] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [days, setDays] = useState(
    Array.from({ length: 7 }, () => ({ enabled: false, start: "10:00", end: "19:00" })),
  );

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<ServiceOut[]>("/me/services"),
      api<WorkingHoursOut[]>("/me/schedule"),
      api<TimeOffOut[]>("/me/time-off"),
      api<ReviewOut[]>("/me/reviews"),
    ])
      .then(([sv, sch, off, rev]) => {
        if (cancelled) return;
        setServices(sv);
        setSchedule(sch);
        setDays((prev) => prev.map((d, wd) => {
          const w = sch.find((x) => x.weekday === wd);
          return w
            ? { enabled: true, start: minutesToHHMM(w.start_min), end: minutesToHHMM(w.end_min) }
            : d;
        }));
        setTimeOff(off);
        // в тестах без мока /me/reviews сюда может попасть объект MASTER (prefix matching)
        setReviews(Array.isArray(rev) ? rev : []);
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

  useEffect(() => {
    setProfileForm({
      bio: profile?.bio ?? "",
      city: profile?.city ?? "",
      experience_years: profile?.experience_years?.toString() ?? "",
    });
  }, [profile]);

  const publicUrl = `${window.location.origin}/${profile?.slug}`;

  async function saveProfile() {
    try {
      await api("/me/profile", {
        method: "PATCH",
        body: {
          bio: profileForm.bio || null,
          city: profileForm.city || null,
          experience_years: profileForm.experience_years ? Number(profileForm.experience_years) : null,
        },
      });
      await reload();
      toast("Профиль сохранён");
    } catch {
      toast("Не удалось сохранить профиль", "error");
    }
  }

  async function uploadPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await apiUpload("/me/profile/photo", file);
      await reload();
      toast("Фото загружено");
    } catch (err) {
      const msg = err instanceof ApiError && err.detail === "image_too_large"
        ? "Фото больше 5 МБ" : "Не удалось загрузить фото";
      toast(msg, "error");
    }
  }

  async function saveSchedule() {
    const body = days
      .map((d, wd) => ({ wd, d }))
      .filter(({ d }) => d.enabled)
      .map(({ wd, d }) => ({
        weekday: wd,
        start_min: hhmmToMinutes(d.start),
        end_min: hhmmToMinutes(d.end),
      }));
    try {
      const updated = await api<WorkingHoursOut[]>("/me/schedule", { method: "PUT", body });
      setSchedule(updated);
      toast("Расписание сохранено");
    } catch {
      toast("Не удалось сохранить расписание", "error");
    }
  }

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
          description: newSvc.description,
        },
      });
      setServices((xs) => [...(xs ?? []), created]);
      setNewSvc({ name: "", duration_min: "60", price_rub: "", description: "" });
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
          description: editSvc.description,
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

  async function moderate(id: number, action: "publish" | "hide") {
    try {
      const updated = await api<ReviewOut>(`/me/reviews/${id}/${action}`, { method: "POST" });
      setReviews((xs) => (xs ?? []).map((x) => (x.id === id ? updated : x)));
    } catch {
      toast("Не удалось обновить отзыв", "error");
    }
  }

  if (loadError) {
    return <Empty text="Не удалось загрузить настройки" />;
  }

  if (!services || !schedule || !timeOff || !reviews) {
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
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">Профиль</h2>
        <div className="flex items-center gap-4 mb-3">
          {profile?.photo_url ? (
            <img src={profile.photo_url} alt="Фото мастера"
                 className="w-16 h-16 rounded-full object-cover" />
          ) : (
            <div className="w-16 h-16 rounded-full bg-raised" />
          )}
          <label className="text-accent text-sm cursor-pointer">
            {profile?.photo_url ? "Заменить фото" : "Загрузить фото"}
            <input type="file" aria-label="Фото" accept="image/jpeg,image/png,image/webp"
                   className="hidden" onChange={uploadPhoto} />
          </label>
        </div>
        <div className="space-y-3">
          <Textarea label="О себе" value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })} />
          <Input label="Город" value={profileForm.city}
                 onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} />
          <Input label="Стаж, лет" type="number" value={profileForm.experience_years}
                 onChange={(e) => setProfileForm({ ...profileForm, experience_years: e.target.value })} />
          <Button variant="ghost" onClick={saveProfile}>Сохранить профиль</Button>
        </div>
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
              <Input label="Описание" value={editSvc.description}
                     onChange={(e) => setEditSvc({ ...editSvc, description: e.target.value })} />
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
                  setEditSvc({ name: s.name, duration_min: String(s.duration_min), price_rub: String(s.price_rub), description: s.description ?? "" });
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
            <Input label="Описание" value={newSvc.description}
                   onChange={(e) => setNewSvc({ ...newSvc, description: e.target.value })} />
            <Button type="submit" variant="ghost" disabled={!newSvc.name || !newSvc.price_rub}>
              Добавить
            </Button>
          </form>
        )}
      </section>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">Расписание</h2>
        {days.map((d, wd) => (
          <div key={wd} className="py-1 flex items-center gap-3 text-sm">
            <label className="flex items-center gap-2 w-20">
              <input
                type="checkbox"
                checked={d.enabled}
                onChange={(e) => setDays((prev) => prev.map((x, i) =>
                  i === wd ? { ...x, enabled: e.target.checked } : x))}
                className="w-4 h-4 accent-[#C9A24B]"
              />
              {WEEKDAYS_SHORT[wd]}
            </label>
            <input
              type="time"
              aria-label={`${WEEKDAYS_SHORT[wd]} начало`}
              disabled={!d.enabled}
              value={d.start}
              onChange={(e) => setDays((prev) => prev.map((x, i) =>
                i === wd ? { ...x, start: e.target.value } : x))}
              className="bg-raised border border-border rounded-control px-2 py-1
                disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
            />
            <span className="text-secondary">–</span>
            <input
              type="time"
              aria-label={`${WEEKDAYS_SHORT[wd]} конец`}
              disabled={!d.enabled}
              value={d.end}
              onChange={(e) => setDays((prev) => prev.map((x, i) =>
                i === wd ? { ...x, end: e.target.value } : x))}
              className="bg-raised border border-border rounded-control px-2 py-1
                disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
        ))}
        <Button variant="ghost" className="mt-3" onClick={saveSchedule}>
          Сохранить расписание
        </Button>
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
        <h2 className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">Отзывы</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-secondary">Отзывов пока нет.</p>
        ) : (
          reviews.map((r) => (
            <div key={r.id} className="py-3 border-b border-border last:border-0">
              <div className="flex items-baseline justify-between">
                <span>{r.client_name}</span>
                <span className="text-accent">{"★".repeat(r.rating ?? 0)}</span>
              </div>
              {r.text && <p className="text-sm text-secondary mt-1">{r.text}</p>}
              <div className="mt-2 flex gap-2 items-center">
                {r.status === "pending" && (
                  <>
                    <Button variant="ghost" onClick={() => moderate(r.id, "publish")}>Опубликовать</Button>
                    <Button variant="danger-ghost" onClick={() => moderate(r.id, "hide")}>Скрыть</Button>
                  </>
                )}
                {r.status === "published" && (
                  <>
                    <span className="text-xs text-sage">Опубликован</span>
                    <Button variant="ghost" onClick={() => moderate(r.id, "hide")}>Скрыть</Button>
                  </>
                )}
                {r.status === "hidden" && (
                  <>
                    <span className="text-xs text-cancelled">Скрыт</span>
                    <Button variant="ghost" onClick={() => moderate(r.id, "publish")}>Опубликовать</Button>
                  </>
                )}
              </div>
            </div>
          ))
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
