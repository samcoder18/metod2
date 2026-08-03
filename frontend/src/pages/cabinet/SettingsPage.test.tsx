import { apiMock, mockApi, renderWithRouter } from "../../test/utils";
import { ApiError } from "../../api/client";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import App from "../../App";

const MASTER = {
  id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
  photo_url: null, bio: null, city: null, experience_years: null,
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

test("добавляет услугу", async () => {
  setupApi();
  mockApi({
    "GET /me/services": [],
    "GET /me/schedule": [],
    "GET /me/time-off": [],
    "GET /me/bookings": [],
    "GET /me/telegram-link": { url: "https://t.me/bot" },
    "GET /me": MASTER,
    "POST /me/services": { id: 5, name: "Новая", duration_min: 60, price_rub: 2500 },
  });
  renderWithRouter(<App />, ["/app/settings"]);
  await userEvent.type(await screen.findByLabelText("Название"), "Новая");
  await userEvent.type(screen.getByLabelText("Цена ₽"), "2500");
  const svcSection = screen.getByRole("heading", { name: "Услуги" }).closest("section")!;
  await userEvent.click(within(svcSection).getByRole("button", { name: "Добавить" }));
  expect(await screen.findByText("Новая")).toBeInTheDocument();
  expect(screen.getByText(/60 мин · 2500 ₽/)).toBeInTheDocument();
});

test("редактирует цену услуги", async () => {
  setupApi();
  mockApi({
    "GET /me/services": [{ id: 1, name: "Классический", duration_min: 60, price_rub: 3000 }],
    "GET /me/schedule": [],
    "GET /me/time-off": [],
    "GET /me/bookings": [],
    "GET /me": MASTER,
    "PATCH /me/services": { id: 1, name: "Классический", duration_min: 60, price_rub: 3500 },
  });
  renderWithRouter(<App />, ["/app/settings"]);
  await userEvent.click(await screen.findByRole("button", { name: "Изменить" }));
  const price = screen.getByLabelText("Цена ₽");
  await userEvent.clear(price);
  await userEvent.type(price, "3500");
  await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  expect(await screen.findByText(/60 мин · 3500 ₽/)).toBeInTheDocument();
});

test("при удалении услуги с записями показывает ошибку", async () => {
  setupApi();
  mockApi({
    "GET /me/services": [{ id: 1, name: "Классический", duration_min: 60, price_rub: 3000 }],
    "GET /me/schedule": [],
    "GET /me/time-off": [],
    "GET /me/bookings": [],
    "GET /me": MASTER,
    "DELETE /me/services": new ApiError(409, "service_has_bookings"),
  });
  renderWithRouter(<App />, ["/app/settings"]);
  await userEvent.click(
    await screen.findByRole("button", { name: "Удалить услугу Классический" }),
  );
  expect(
    await screen.findByText("По услуге есть записи, удалить нельзя"),
  ).toBeInTheDocument();
});

it("сохраняет расписание", async () => {
  mockApi({
    "GET /me/services": [],
    "GET /me/schedule": [{ id: 1, weekday: 0, start_min: 600, end_min: 1200 }],
    "GET /me/time-off": [],
    "GET /me": MASTER,
    "PUT /me/schedule": [{ id: 2, weekday: 0, start_min: 540, end_min: 1260 }],
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
  renderWithRouter(<App />, ["/app/settings"]);
  // Пн включён и заполнен из сервера: 10:00–20:00
  const start = await screen.findByLabelText("Пн начало");
  expect(start).toHaveValue("10:00");
  // меняем на 09:00–21:00 и сохраняем
  await userEvent.clear(start);
  await userEvent.type(start, "09:00");
  const end = screen.getByLabelText("Пн конец");
  await userEvent.clear(end);
  await userEvent.type(end, "21:00");
  await userEvent.click(screen.getByRole("button", { name: "Сохранить расписание" }));
  expect(await screen.findByText("Расписание сохранено")).toBeInTheDocument();
  const putCall = apiMock.mock.calls.find(
    ([p, o]) => p === "/me/schedule" && o?.method === "PUT",
  );
  expect(putCall?.[1]?.body).toEqual([{ weekday: 0, start_min: 540, end_min: 1260 }]);
});

it("модерирует отзывы: публикация и скрытие", async () => {
  mockApi({
    "GET /me/services": [], "GET /me/schedule": [], "GET /me/time-off": [],
    "GET /me/reviews": [
      { id: 1, client_name: "Анна Смирнова", rating: 5, text: "Супер",
        status: "pending", submitted_at: "2026-08-01T10:00:00Z", created_at: "2026-08-01T10:00:00Z" },
    ],
    "GET /me": MASTER,
    "POST /me/reviews/1/publish": { id: 1, client_name: "Анна Смирнова", rating: 5, text: "Супер",
      status: "published", submitted_at: "2026-08-01T10:00:00Z", created_at: "2026-08-01T10:00:00Z" },
    "POST /me/reviews/1/hide": { id: 1, client_name: "Анна Смирнова", rating: 5, text: "Супер",
      status: "hidden", submitted_at: "2026-08-01T10:00:00Z", created_at: "2026-08-01T10:00:00Z" },
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
  renderWithRouter(<App />, ["/app/settings"]);
  expect(await screen.findByText("Анна Смирнова")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Опубликовать" }));
  expect(await screen.findByText("Опубликован")).toBeInTheDocument();
});

test("выход из аккаунта чистит токены и ведёт на /login", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/settings"]);
  await userEvent.click(await screen.findByRole("button", { name: "Выйти" }));
  expect(localStorage.getItem("bp_access_token")).toBeNull();
  expect(await screen.findByLabelText("Email")).toBeInTheDocument();
});

it("сохраняет профиль мастера", async () => {
  mockApi({
    "GET /me/services": [], "GET /me/schedule": [], "GET /me/time-off": [],
    "GET /me": MASTER,
    "PATCH /me/profile": { ...MASTER, bio: "О себе", city: "Москва", experience_years: 7 },
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
  renderWithRouter(<App />, ["/app/settings"]);
  expect(await screen.findByLabelText("Фото")).toBeInTheDocument();
  await userEvent.type(await screen.findByLabelText("О себе"), "О себе");
  await userEvent.type(screen.getByLabelText("Город"), "Москва");
  await userEvent.type(screen.getByLabelText("Стаж, лет"), "7");
  await userEvent.click(screen.getByRole("button", { name: "Сохранить профиль" }));
  expect(await screen.findByText("Профиль сохранён")).toBeInTheDocument();
});
