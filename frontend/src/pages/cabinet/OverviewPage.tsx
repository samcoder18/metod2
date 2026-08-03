import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { api } from "../../api/client";
import type { StatsOut } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { Skeleton } from "../../components/ui/Skeleton";
import { fmtPrice, fmtTime } from "../../lib/format";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return "Доброй ночи";
  if (h < 12) return "Доброе утро";
  if (h < 18) return "Добрый день";
  return "Добрый вечер";
}

function MetricCard({
  to, value, label,
}: {
  to: string; value: string; label: string;
}) {
  return (
    <Link
      to={to}
      className="block p-4 bg-surface border border-border rounded-card
        transition-colors hover:border-accent"
    >
      <p className="font-tenor text-2xl">{value}</p>
      <p className="text-xs text-secondary mt-1">{label}</p>
    </Link>
  );
}

export default function OverviewPage() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<StatsOut | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<StatsOut>("/me/stats")
      .then((s) => { if (!cancelled) setStats(s); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, []);

  const dateStr = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long", day: "numeric", month: "long",
  }).format(new Date());

  if (error) {
    return <p className="font-cormorant italic text-2xl text-secondary py-16 text-center">
      Не удалось загрузить статистику
    </p>;
  }
  if (!stats) return <Skeleton rows={4} />;

  return (
    <div>
      <p className="text-[11px] uppercase tracking-brand text-secondary mb-2">{dateStr}</p>
      <h1 className="font-tenor text-2xl mb-6">
        {greeting()}, {profile?.practice_name ?? "мастер"}
      </h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        <MetricCard to="/app/calendar" value={String(stats.today.count)} label="записей сегодня" />
        <MetricCard to="/app/calendar" value={fmtPrice(stats.week.revenue_rub)} label="выручка недели" />
        <MetricCard to="/app/calendar" value={`${stats.week.occupancy_pct}%`} label="загрузка недели" />
        <MetricCard
          to="/app/requests"
          value={String(stats.pending_requests)}
          label={stats.pending_requests > 0 ? "новых заявок" : "заявок нет"}
        />
      </div>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-brand text-secondary mb-3">Сегодня</h2>
        {stats.today.upcoming.length === 0 ? (
          <p className="text-sm text-secondary">Записей больше нет.</p>
        ) : (
          stats.today.upcoming.map((b) => (
            <div key={b.id} className="py-2 flex items-baseline gap-3">
              <span className="font-semibold w-12">
                {fmtTime(b.starts_at, profile?.timezone ?? "Europe/Moscow")}
              </span>
              <span className="flex-1 truncate">{b.client_name}</span>
              <span className="text-sm text-secondary truncate">{b.service_name}</span>
            </div>
          ))
        )}
        {stats.today.free_windows.length > 0 && (
          <p className="text-sm text-secondary mt-2">
            Свободно {stats.today.free_windows.map(([s, e]) => `${s}–${e}`).join(" · ")}
          </p>
        )}
      </section>

      <section className="py-4 border-b border-border">
        <h2 className="text-[11px] uppercase tracking-brand text-secondary mb-3">Клиенты</h2>
        <p className="text-sm">
          Новых за 30 дней: <span className="text-accent">{stats.clients.new_30d}</span>
          {" · "}повторных визитов: <span className="text-accent">{stats.clients.repeat_share_pct}%</span>
        </p>
        {stats.clients.sleeping.length > 0 && (
          <div className="mt-3">
            <p className="text-sm text-secondary mb-1">Давно не были:</p>
            {stats.clients.sleeping.map((c) => (
              <Link
                key={c.id}
                to={`/app/clients/${c.id}`}
                className="block py-1 text-sm hover:text-accent transition-colors"
              >
                {c.name}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
