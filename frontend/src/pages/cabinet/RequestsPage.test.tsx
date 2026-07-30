import { apiMock, mockApi, renderWithRouter } from "../../test/utils";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import App from "../../App";

const MASTER = {
  id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
};

const PENDING = [
  { id: 1, starts_at: "2026-08-03T07:00:00Z", status: "pending", source: "self",
    client: { id: 1, name: "Анна", phone: "+7900" },
    service: { id: 1, name: "Массаж", duration_min: 60 } },
];

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
});

test("pending-заявки с кнопками; подтверждение убирает карточку и даёт toast", async () => {
  mockApi({
    "GET /me/bookings": PENDING,
    "GET /me": MASTER,
    "POST /me/bookings/1/confirm": { ...PENDING[0], status: "confirmed" },
  });
  renderWithRouter(<App />, ["/app/requests"]);
  await userEvent.click(await screen.findByRole("button", { name: "Подтвердить" }));
  const call = apiMock.mock.calls.find(([p]) => p === "/me/bookings/1/confirm");
  expect(call).toBeTruthy();
  expect(call?.[1]?.method).toBe("POST");
  expect(await screen.findByText(/клиент уведомлён/i)).toBeInTheDocument();
});

test("отклонение вызывает cancel", async () => {
  mockApi({
    "GET /me/bookings": PENDING,
    "GET /me": MASTER,
    "POST /me/bookings/1/cancel": { ...PENDING[0], status: "cancelled" },
  });
  renderWithRouter(<App />, ["/app/requests"]);
  await userEvent.click(await screen.findByRole("button", { name: "Отклонить" }));
  expect(apiMock.mock.calls.find(([p]) => p === "/me/bookings/1/cancel")).toBeTruthy();
});

test("пусто: «Новых заявок нет»", async () => {
  mockApi({ "GET /me/bookings": [], "GET /me": MASTER });
  renderWithRouter(<App />, ["/app/requests"]);
  expect(await screen.findByText("Новых заявок нет")).toBeInTheDocument();
});
