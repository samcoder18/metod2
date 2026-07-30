import { apiMock, mockApi, renderWithRouter } from "../../test/utils";
import { ApiError } from "../../api/client";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import App from "../../App";

const MASTER = {
  id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
};

const SERVICES = [{ id: 1, name: "Массаж", duration_min: 60, price_rub: 3000 }];
const SCHEDULE = [{ id: 1, weekday: 0, start_min: 600, end_min: 1200 }];
const TIME_OFF = [{ id: 3, date: "2026-09-01", reason: "отпуск" }];

function setupApi() {
  mockApi({
    "GET /me/services": SERVICES,
    "GET /me/schedule": SCHEDULE,
    "GET /me/time-off": TIME_OFF,
    "GET /me/bookings": [],
    "GET /me": MASTER,
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("ссылка на публичную страницу + кнопка «Скопировать»", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/settings"]);
  expect(await screen.findByText(/\/anna/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Скопировать" })).toBeInTheDocument();
});

test("список выходных с удалением", async () => {
  setupApi();
  mockApi({
    "GET /me/services": SERVICES,
    "GET /me/schedule": SCHEDULE,
    "GET /me/time-off": TIME_OFF,
    "GET /me/bookings": [],
    "GET /me": MASTER,
    "DELETE /me/time-off/3": undefined,
  });
  renderWithRouter(<App />, ["/app/settings"]);
  expect(await screen.findByText("2026-09-01")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Удалить выходной 2026-09-01" }));
  expect(apiMock.mock.calls.find(([p, o]) => p === "/me/time-off/3" && o?.method === "DELETE")).toBeTruthy();
});

test("ошибка удаления выходного → error-toast, строка остаётся", async () => {
  setupApi();
  mockApi({
    "GET /me/services": SERVICES,
    "GET /me/schedule": SCHEDULE,
    "GET /me/time-off": TIME_OFF,
    "GET /me/bookings": [],
    "GET /me": MASTER,
    "DELETE /me/time-off/3": new ApiError(500, "boom"),
  });
  renderWithRouter(<App />, ["/app/settings"]);
  await userEvent.click(await screen.findByRole("button", { name: "Удалить выходной 2026-09-01" }));
  expect(await screen.findByText("Не удалось удалить выходной")).toBeInTheDocument();
  expect(screen.getByText("2026-09-01")).toBeInTheDocument();
});

test("уведомления: бот не подключён → ссылка t.me из /me/telegram-link", async () => {
  setupApi();
  mockApi({
    "GET /me/services": SERVICES,
    "GET /me/schedule": SCHEDULE,
    "GET /me/time-off": TIME_OFF,
    "GET /me/bookings": [],
    "GET /me/telegram-link": { url: "https://t.me/booking_platform_dev_bot?start=m_tok" },
    "GET /me": MASTER,
  });
  renderWithRouter(<App />, ["/app/settings"]);
  const link = await screen.findByRole("link", { name: /Подключить бота/i });
  expect(link).toHaveAttribute("href", "https://t.me/booking_platform_dev_bot?start=m_tok");
});

test("выход из аккаунта чистит токены и ведёт на /login", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/settings"]);
  await userEvent.click(await screen.findByRole("button", { name: "Выйти" }));
  expect(localStorage.getItem("bp_access_token")).toBeNull();
  expect(await screen.findByLabelText("Email")).toBeInTheDocument();
});
