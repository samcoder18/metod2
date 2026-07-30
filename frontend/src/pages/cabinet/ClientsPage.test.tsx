import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { apiMock, mockApi, renderWithRouter } from "../../test/utils";
import { ApiError } from "../../api/client";
import App from "../../App";

const MASTER = {
  id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
};

const CLIENTS = [
  { id: 1, name: "Анна", phone: "+79001111111", telegram_connected: true, visits: 3,
    last_visit: "2026-07-20T07:00:00Z" },
  { id: 2, name: "Борис", phone: "+79002222222", telegram_connected: false, visits: 0,
    last_visit: null },
];

const DETAIL = {
  id: 1, name: "Анна", phone: "+79001111111", telegram_connected: true,
  history: [
    { id: 10, starts_at: "2026-07-20T07:00:00Z", status: "done", service_name: "Массаж" },
  ],
  notes: [
    { id: 5, text: "грыжа L4", flags: ["contraindication"], booking_id: null,
      created_at: "2026-07-20T08:00:00Z" },
  ],
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
});

test("список клиентов: имя, визиты, последний визит", async () => {
  mockApi({ "GET /me/clients": CLIENTS, "GET /me": MASTER, "GET /me/bookings": [] });
  renderWithRouter(<App />, ["/app/clients"]);
  expect(await screen.findByText("Анна")).toBeInTheDocument();
  expect(screen.getByText(/3 визита/)).toBeInTheDocument();
  expect(screen.getByText("Борис")).toBeInTheDocument();
});

test("поиск уходит в query-параметр", async () => {
  mockApi({ "GET /me/clients": CLIENTS, "GET /me": MASTER, "GET /me/bookings": [] });
  renderWithRouter(<App />, ["/app/clients"]);
  await userEvent.type(await screen.findByLabelText("Поиск"), "борис");
  await userEvent.click(screen.getByRole("button", { name: "Найти" }));
  const call = apiMock.mock.calls.find(([p]) => String(p).includes("query="));
  expect(String(call?.[0])).toContain("query=");
});

test("карточка: история и заметки с бейджем противопоказаний", async () => {
  mockApi({
    "GET /me/clients/1": DETAIL,
    "GET /me/clients": CLIENTS,
    "GET /me": MASTER,
    "GET /me/bookings": [],
  });
  renderWithRouter(<App />, ["/app/clients/1"]);
  expect(await screen.findByText("Массаж")).toBeInTheDocument();
  // Начальная вкладка — «История»; заметки открываем кликом по вкладке
  await userEvent.click(screen.getByRole("button", { name: "Заметки" }));
  expect(await screen.findByText("грыжа L4")).toBeInTheDocument();
  expect(screen.getByText("Противопоказания")).toBeInTheDocument();
  expect(screen.getByText("Telegram подключен")).toBeInTheDocument();
});

test("добавление заметки с флагом", async () => {
  mockApi({
    "GET /me/clients/1": DETAIL,
    "GET /me/clients": CLIENTS,
    "GET /me": MASTER,
    "GET /me/bookings": [],
    "POST /me/clients/1/notes": { id: 6, text: "новая", flags: ["contraindication"], booking_id: null, created_at: "2026-07-28T10:00:00Z" },
  });
  renderWithRouter(<App />, ["/app/clients/1"]);
  await userEvent.click(await screen.findByRole("button", { name: "Заметки" }));
  await userEvent.click(await screen.findByRole("button", { name: "Добавить заметку" }));
  const sheet = await screen.findByRole("dialog");
  await userEvent.type(within(sheet).getByLabelText("Заметка"), "новая");
  await userEvent.click(within(sheet).getByLabelText("Противопоказания"));
  await userEvent.click(within(sheet).getByRole("button", { name: "Сохранить" }));
  const call = apiMock.mock.calls.find(([p]) => p === "/me/clients/1/notes");
  expect(call?.[1]?.body).toEqual({
    text: "новая", flags: ["contraindication"],
  });
});

test("карточка: ошибка загрузки → экран ошибки с кнопкой «К списку»", async () => {
  mockApi({
    "GET /me/clients/1": new ApiError(404, "client_not_found"),
    "GET /me": MASTER,
    "GET /me/bookings": [],
  });
  renderWithRouter(<App />, ["/app/clients/1"]);
  expect(await screen.findByText("Не удалось загрузить клиента")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "К списку" })).toBeInTheDocument();
});
