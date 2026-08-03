import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { api } from "../../api/client";
import type { BookingOut } from "../../api/types";
import { toApiDate } from "../../lib/format";
import { useAuth } from "../../auth/AuthContext";
import {
  CalendarIcon, InboxIcon, OverviewIcon, SettingsIcon, UsersIcon,
} from "../../components/ui/icons";

export interface CabinetOutletContext {
  refreshPending: () => void;
}

const NAV = [
  { to: "/app/overview", label: "Обзор", Icon: OverviewIcon, testid: "nav-icon-overview" },
  { to: "/app/calendar", label: "Календарь", Icon: CalendarIcon, testid: "nav-icon-calendar" },
  { to: "/app/requests", label: "Заявки", Icon: InboxIcon, testid: "nav-icon-requests" },
  { to: "/app/clients", label: "Клиенты", Icon: UsersIcon, testid: "nav-icon-clients" },
  { to: "/app/settings", label: "Настройки", Icon: SettingsIcon, testid: "nav-icon-settings" },
];

export default function CabinetLayout() {
  const { profile } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);

  const refreshPending = useCallback(() => {
    api<BookingOut[]>(`/me/bookings?status=pending&date_from=${toApiDate(new Date())}`)
      .then((xs) => setPendingCount(xs.length))
      .catch(() => {});
  }, []);

  useEffect(() => { refreshPending(); }, [refreshPending]);

  return (
    <div className="min-h-screen md:flex">
      {/* Десктоп: sidebar */}
      <nav
        aria-label="Основная навигация"
        data-testid="sidebar"
        className="hidden md:flex md:flex-col md:w-60 md:shrink-0
          md:border-r md:border-border md:p-4 md:min-h-screen"
      >
        <p className="font-tenor text-lg px-3 py-4 truncate">
          {profile?.practice_name ?? "Кабинет"}
        </p>
        <div className="flex-1 flex flex-col gap-1">
          {NAV.map(({ to, label, Icon, testid }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-control text-sm transition-colors
                 ${isActive ? "text-accent bg-raised" : "text-secondary hover:text-foreground"}`
              }
            >
              <span data-testid={testid} className="inline-flex">
                <Icon className="w-5 h-5" />
              </span>
              {label}
              {label === "Заявки" && pendingCount > 0 && (
                <span className="ml-auto text-xs text-accent">{pendingCount}</span>
              )}
            </NavLink>
          ))}
        </div>
        <div data-testid="sidebar-profile" className="border-t border-border mt-4 pt-3 px-3">
          <p className="text-sm truncate">{profile?.practice_name ?? profile?.email}</p>
          <p className="text-xs text-secondary truncate">{profile?.email}</p>
        </div>
      </nav>

      <div className="flex-1 max-w-[960px] mx-auto w-full px-4 pt-6 pb-20 md:pb-6">
        <Outlet context={{ refreshPending } satisfies CabinetOutletContext} />
      </div>

      {/* Мобильный: bottom-nav */}
      <nav aria-label="Основная навигация" className="md:hidden fixed bottom-0 left-0 right-0 bg-surface border-t border-border flex">
        {NAV.map(({ to, label, Icon, testid }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex-1 py-2 flex flex-col items-center gap-1 text-[10px] uppercase
               tracking-wider relative transition-colors
               ${isActive ? "text-accent" : "text-secondary"}`
            }
          >
            <span data-testid={testid} className="inline-flex">
              <Icon className="w-5 h-5" />
            </span>
            {label}
            {label === "Заявки" && pendingCount > 0 && (
              <span className="absolute top-1 right-4 text-[10px] text-accent">
                {pendingCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
