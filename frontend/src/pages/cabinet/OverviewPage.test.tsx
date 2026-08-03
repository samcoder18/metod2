import { screen } from "@testing-library/react";

import { mockApi, renderWithRouter } from "../../test/utils";
import { fmtPrice } from "../../lib/format";
import App from "../../App";

const MASTER = {
  id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
};

const STATS = {
  today: {
    count: 2,
    next_booking: { id: 1, starts_at: "2026-08-03T12:00:00Z", client_name: "Анна", service_name: "Массаж" },
    upcoming: [
      { id: 1, starts_at: "2026-08-03T12:00:00Z", client_name: "Анна", service_name: "Массаж" },
      { id: 2, starts_at: "2026-08-03T15:00:00Z", client_name: "Олег", service_name: "Спортивный" },
    ],
    free_windows: [["10:00", "12:00"], ["16:00", "18:00"]],
  },
  week: { bookings_count: 5, revenue_rub: 15000, occupancy_pct: 42 },
  clients: {
    new_30d: 3,
    repeat_share_pct: 50,
    sleeping: [{ id: 7, name: "Старый Клиент", last_visit: "2026-05-01T10:00:00Z" }],
  },
  pending_requests: 2,
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
});

it("показывает метрики, записи сегодня и свободные окна", async () => {
  mockApi({
    "GET /me/stats": STATS,
    "GET /me/bookings": [],
    "GET /me": MASTER,
  });
  renderWithRouter(<App />, ["/app/overview"]);
  expect(await screen.findByText(fmtPrice(15000))).toBeInTheDocument();
  expect(screen.getByText("42%")).toBeInTheDocument();
  expect(screen.getByText("Анна")).toBeInTheDocument();
  expect(screen.getByText(/Свободно 10:00–12:00/)).toBeInTheDocument();
  expect(screen.getByText("Старый Клиент")).toBeInTheDocument();
});
