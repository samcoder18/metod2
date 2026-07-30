import { apiMock, mockApi, renderWithRouter } from "../test/utils";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ApiError } from "../api/client";
import App from "../App";

const NEW_MASTER = {
  id: 1, email: "m@example.com", practice_name: null, slug: null,
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
};

function setupApi() {
  mockApi({
    "GET /me/services": [],
    "GET /me/schedule": [],
    "GET /me": NEW_MASTER,
    "PATCH /me/profile": { ...NEW_MASTER, practice_name: "Студия", slug: "anna" },
    "POST /me/services": { id: 1, name: "Массаж", duration_min: 60, price_rub: 3000 },
    "PUT /me/schedule": [{ id: 1, weekday: 0, start_min: 600, end_min: 1200 }],
  });
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("новый мастер со /app попадает на онбординг; шаг 1: профиль", async () => {
  setupApi();
  renderWithRouter(<App />, ["/app/calendar"]);
  expect(await screen.findByText("Шаг 1 из 3")).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Название практики"), "Студия");
  await userEvent.type(screen.getByLabelText("Slug"), "anna");
  await userEvent.click(screen.getByRole("button", { name: "Далее" }));
  const patch = apiMock.mock.calls.find(([p]) => p === "/me/profile");
  expect(patch?.[1]?.body).toMatchObject({
    practice_name: "Студия", slug: "anna",
  });
  expect(await screen.findByText("Шаг 2 из 3")).toBeInTheDocument();
});

test("409 slug_taken — ошибка под полем, шаг не пропускается", async () => {
  setupApi();
  mockApi({
    "GET /me": NEW_MASTER,
    "PATCH /me/profile": new ApiError(409, "slug_taken"),
  });
  renderWithRouter(<App />, ["/onboarding"]);
  await userEvent.type(await screen.findByLabelText("Название практики"), "Студия");
  await userEvent.type(screen.getByLabelText("Slug"), "anna");
  await userEvent.click(screen.getByRole("button", { name: "Далее" }));
  expect(await screen.findByText(/занят/i)).toBeInTheDocument();
  expect(screen.getByText("Шаг 1 из 3")).toBeInTheDocument();
});

test("шаг 2: добавление услуги; без услуг «Далее» disabled", async () => {
  setupApi();
  mockApi({
    "GET /me/services": [],
    "GET /me": { ...NEW_MASTER, slug: "anna", practice_name: "Студия" },
    "POST /me/services": { id: 1, name: "Массаж", duration_min: 60, price_rub: 3000 },
  });
  renderWithRouter(<App />, ["/onboarding?step=2"]);
  const next = await screen.findByRole("button", { name: "Далее" });
  expect(next).toBeDisabled();
  await userEvent.type(screen.getByLabelText("Название"), "Массаж");
  await userEvent.type(screen.getByLabelText("Длительность, мин"), "60");
  await userEvent.type(screen.getByLabelText("Цена, ₽"), "3000");
  await userEvent.click(screen.getByRole("button", { name: "+ Добавить услугу" }));
  expect(await screen.findByText("Массаж")).toBeInTheDocument();
  expect(next).toBeEnabled();
});

test("шаг 3: расписание отправляется минутами; успех показывает ссылку", async () => {
  setupApi();
  mockApi({
    "GET /me/schedule": [],
    "GET /me": { ...NEW_MASTER, slug: "anna", practice_name: "Студия" },
    "PUT /me/schedule": [{ id: 1, weekday: 0, start_min: 600, end_min: 1200 }],
  });
  renderWithRouter(<App />, ["/onboarding?step=3"]);
  // понедельник включён по умолчанию, 10:00–20:00
  await userEvent.click(await screen.findByRole("button", { name: "Запустить запись" }));
  const put = apiMock.mock.calls.find(([p]) => p === "/me/schedule");
  expect(put?.[1]?.body).toEqual([
    { weekday: 0, start_min: 600, end_min: 1200 },
    { weekday: 1, start_min: 600, end_min: 1200 },
    { weekday: 2, start_min: 600, end_min: 1200 },
    { weekday: 3, start_min: 600, end_min: 1200 },
    { weekday: 4, start_min: 600, end_min: 1200 },
  ]);
  expect(await screen.findByText(/anna/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Скопировать" })).toBeInTheDocument();
});

test("шаг 2: ошибка добавления услуги показывается текстом", async () => {
  setupApi();
  mockApi({
    "GET /me/services": [],
    "GET /me": { ...NEW_MASTER, slug: "anna", practice_name: "Студия" },
    "POST /me/services": new ApiError(500, "boom"),
  });
  renderWithRouter(<App />, ["/onboarding?step=2"]);
  await userEvent.type(await screen.findByLabelText("Название"), "Массаж");
  await userEvent.type(screen.getByLabelText("Длительность, мин"), "60");
  await userEvent.type(screen.getByLabelText("Цена, ₽"), "3000");
  await userEvent.click(screen.getByRole("button", { name: "+ Добавить услугу" }));
  expect(await screen.findByText(/не удалось добавить услугу/i)).toBeInTheDocument();
});

test("шаг 1: пустое название практики — ошибка, PATCH не уходит", async () => {
  setupApi();
  renderWithRouter(<App />, ["/onboarding"]);
  await userEvent.type(await screen.findByLabelText("Slug"), "anna");
  await userEvent.click(screen.getByRole("button", { name: "Далее" }));
  expect(await screen.findByText(/укажите название практики/i)).toBeInTheDocument();
  expect(apiMock.mock.calls.find(([p]) => p === "/me/profile")).toBeUndefined();
});
