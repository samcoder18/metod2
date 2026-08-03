import { apiMock, mockApi, renderWithRouter } from "../../test/utils";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import App from "../../App";
import { toApiDate } from "../../lib/format";

const MASTER = {
  id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
});

function setupApi(bookingResponse?: unknown) {
  mockApi({
    "GET /me/bookings": [],
    "GET /me/services": [{ id: 1, name: "Массаж", duration_min: 60, price_rub: 3000 }],
    "GET /me/clients": [{ id: 5, name: "Анна", phone: "+79001111111", telegram_connected: false, visits: 3, last_visit: null }],
    "GET /public/anna/slots": { date: toApiDate(new Date()), slots: ["10:00", "11:00"] },
    "GET /me/free-windows": { date: toApiDate(new Date()), windows: [] },
    "GET /me": MASTER,
    "POST /me/bookings": bookingResponse ?? {
      id: 9, starts_at: "2026-08-03T07:00:00Z", status: "confirmed", source: "master",
      client: { id: 5, name: "Анна", phone: "+79001111111" },
      service: { id: 1, name: "Массаж", duration_min: 60 },
    },
  });
}

test("FAB → шторка: существующий клиент, услуга, слот, создание", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/calendar"]);
  await userEvent.click(await screen.findByRole("button", { name: "Новая запись" }));
  const sheet = await screen.findByRole("dialog");
  await userEvent.click(within(sheet).getByText("Анна")); // выбор клиента из поиска
  await userEvent.click(within(sheet).getByText("Массаж"));
  await userEvent.click(await within(sheet).findByRole("button", { name: "10:00" }));
  await userEvent.click(within(sheet).getByRole("button", { name: "Создать запись" }));
  const call = apiMock.mock.calls.find(([p]) => p === "/me/bookings");
  expect(call?.[1]?.body).toMatchObject({
    service_id: 1, client_id: 5, time: "10:00",
  });
});

test("новый клиент: имя + телефон вместо client_id", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/calendar"]);
  await userEvent.click(await screen.findByRole("button", { name: "Новая запись" }));
  const sheet = await screen.findByRole("dialog");
  await userEvent.click(within(sheet).getByRole("button", { name: "Новый клиент" }));
  await userEvent.type(within(sheet).getByLabelText("Имя"), "Борис");
  await userEvent.type(within(sheet).getByLabelText("Телефон"), "9002222222");
  await userEvent.click(within(sheet).getByText("Массаж"));
  await userEvent.click(await within(sheet).findByRole("button", { name: "11:00" }));
  await userEvent.click(within(sheet).getByRole("button", { name: "Создать запись" }));
  const call = apiMock.mock.calls.find(([p]) => p === "/me/bookings");
  expect(call?.[1]?.body).toMatchObject({
    name: "Борис", phone: "+79002222222", time: "11:00",
  });
});
