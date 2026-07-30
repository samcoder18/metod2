import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { api } from "../../api/client";
import type { BookingOut } from "../../api/types";
import { toApiDate } from "../../lib/format";

const NAV = [
  { to: "/app/calendar", label: "Календарь" },
  { to: "/app/requests", label: "Заявки" },
  { to: "/app/clients", label: "Клиенты" },
  { to: "/app/settings", label: "Настройки" },
];

export default function CabinetLayout() {
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    api<BookingOut[]>(`/me/bookings?status=pending&date_from=${toApiDate(new Date())}`)
      .then((xs) => setPendingCount(xs.length))
      .catch(() => {});
  }, []);

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex-1 py-3 text-center text-[10px] uppercase tracking-wider relative
     ${isActive ? "text-accent" : "text-secondary"}`;

  return (
    <div className="min-h-screen md:flex">
      {/* Десктоп: sidebar */}
      <nav className="hidden md:flex md:flex-col md:w-60 md:border-r md:border-border md:p-4 md:gap-1">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} className={linkCls}>
            {n.label}
            {n.label === "Заявки" && pendingCount > 0 && (
              <span className="ml-1 text-accent"> {pendingCount}</span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="flex-1 max-w-[960px] mx-auto w-full px-4 pt-6 pb-20 md:pb-6">
        <Outlet />
      </div>
      {/* Мобильный: bottom-nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-surface border-t border-border flex">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} className={linkCls}>
            {n.label}
            {n.label === "Заявки" && pendingCount > 0 && (
              <span className="absolute top-1 right-2 text-[10px] text-accent">{pendingCount}</span>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
