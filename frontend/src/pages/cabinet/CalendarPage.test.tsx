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

const TODAY = toApiDate(new Date());

const BOOKINGS = [
  { id: 1, starts_at: `${TODAY}T07:00:00Z`, status: "confirmed", source: "self",
    client: { id: 1, name: "Анна", phone: "+79001111111" },
    service: { id: 1, name: "Массаж", duration_min: 60 } },
  { id: 2, starts_at: `${TODAY}T09:30:00Z`, status: "pending", source: "self",
    client: { id: 2, name: "Борис", phone: "+79002222222" },
    service: { id: 1, name: "Массаж", duration_min: 60 } },
];

function setupApi(overrides: Record<string, unknown> = {}) {
  mockApi({
    "GET /me/bookings": BOOKINGS,
    "GET /me/free-windows": { date: TODAY, windows: [] },
    "GET /me": MASTER,
    ...overrides,
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("день: записи списком по времени", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/calendar"]);
  expect(await screen.findByText("Анна")).toBeInTheDocument();
  expect(screen.getByText("Борис")).toBeInTheDocument();
});

test("тап по записи → bottom sheet с действиями; «Не пришёл» обновляет статус", async () => {
  setupApi({
    "POST /me/bookings/1/no_show": { ...BOOKINGS[0], status: "no_show" },
  });
  renderWithRouter(<App />, ["/app/calendar"]);
  await userEvent.click(await screen.findByText("Анна"));
  const sheet = await screen.findByRole("dialog");
  await userEvent.click(within(sheet).getByRole("button", { name: "Не пришёл" }));
  const call = apiMock.mock.calls.find(([p]) => p === "/me/bookings/1/no_show");
  expect(call).toBeTruthy();
  expect(call?.[1]?.method).toBe("POST");
});

test("«Завершить сеанс» → поле заметки + чекбокс противопоказаний, POST /done", async () => {
  setupApi({
    "POST /me/bookings/1/done": { ...BOOKINGS[0], status: "done" },
  });
  renderWithRouter(<App />, ["/app/calendar"]);
  await userEvent.click(await screen.findByText("Анна"));
  const sheet = await screen.findByRole("dialog");
  await userEvent.click(within(sheet).getByRole("button", { name: "Завершить сеанс" }));
  await userEvent.type(within(sheet).getByLabelText("Заметка"), "спина лучше");
  await userEvent.click(within(sheet).getByLabelText("Противопоказания"));
  await userEvent.click(within(sheet).getByRole("button", { name: "Сохранить" }));
  const call = apiMock.mock.calls.find(([p]) => p === "/me/bookings/1/done");
  expect(call?.[1]?.body).toEqual({
    text: "спина лучше", flags: ["contraindication"],
  });
});

test("неделя: чипы по колонкам дней", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/calendar"]);
  await userEvent.click(await screen.findByRole("button", { name: "Неделя" }));
  expect((await screen.findAllByText("Анна")).length).toBeGreaterThan(0);
});

test("показывает свободные окна дня", async () => {
  mockApi({
    "GET /me/bookings": [],
    "GET /me/free-windows": { date: TODAY, windows: [["14:00", "15:30"]] },
    "GET /me": MASTER,
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
  renderWithRouter(<App />, ["/app/calendar"]);
  expect(await screen.findByText(/Свободно 14:00–15:30/)).toBeInTheDocument();
});

test("в недельном виде у чипов цветовая точка статуса", async () => {
  const soon = new Date(Date.now() + 2 * 3600_000).toISOString();
  mockApi({
    "GET /me/bookings": [
      {
        id: 1, starts_at: soon, status: "pending", source: "self",
        client: { id: 1, name: "Анна", phone: "+7999" },
        service: { id: 1, name: "Массаж", duration_min: 60 },
      },
    ],
    "GET /me/free-windows": { date: TODAY, windows: [] },
    "GET /me": MASTER,
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
  renderWithRouter(<App />, ["/app/calendar"]);
  await userEvent.click(await screen.findByRole("button", { name: "Неделя" }));
  expect(await screen.findByTestId("status-dot-pending")).toBeInTheDocument();
});
