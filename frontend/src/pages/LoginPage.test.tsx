import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// utils.tsx регистрирует vi.mock("../api/client") — импортировать до App,
// чтобы мок применился к модулю до его первой загрузки.
import { mockApi, renderWithRouter } from "../test/utils";
import { ApiError } from "../api/client";
import App from "../App";

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("форма входа: email + пароль, успешный вход ведёт на «Обзор» (/app → /app/overview)", async () => {
  mockApi({
    "POST /auth/login": { access_token: "a", refresh_token: "r", token_type: "bearer" },
    "GET /me/bookings": [],
    "GET /me/free-windows": { date: "2026-08-03", windows: [] },
    "GET /me/stats": {
      today: { count: 0, next_booking: null, upcoming: [], free_windows: [] },
      week: { bookings_count: 0, revenue_rub: 0, occupancy_pct: 0 },
      clients: { new_30d: 0, repeat_share_pct: 0, sleeping: [] },
      pending_requests: 0,
    },
    "GET /me": { id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
                 timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
                 telegram_connected: false },
  });
  renderWithRouter(<App />, ["/login"]);
  await userEvent.type(screen.getByLabelText("Email"), "m@example.com");
  await userEvent.type(screen.getByLabelText("Пароль"), "secret123");
  await userEvent.click(screen.getByRole("button", { name: "Войти" }));
  await waitFor(() => expect(screen.queryByLabelText("Email")).not.toBeInTheDocument());
  expect(localStorage.getItem("bp_access_token")).toBe("a");
  // дефолтный редирект — /app, index-редирект в App.tsx уводит на overview
  expect(await screen.findByRole("heading", { name: "Сегодня" })).toBeInTheDocument();
});

test("ошибка входа показывается текстом", async () => {
  mockApi({ "POST /auth/login": new ApiError(401, "invalid_credentials") });
  renderWithRouter(<App />, ["/login"]);
  await userEvent.type(screen.getByLabelText("Email"), "m@example.com");
  await userEvent.type(screen.getByLabelText("Пароль"), "wrongpass");
  await userEvent.click(screen.getByRole("button", { name: "Войти" }));
  expect(await screen.findByText(/неверный email или пароль/i)).toBeInTheDocument();
});

test("переключение на регистрацию", async () => {
  mockApi({});
  renderWithRouter(<App />, ["/login"]);
  await userEvent.click(screen.getByText("Регистрация"));
  expect(screen.getByRole("button", { name: "Создать аккаунт" })).toBeInTheDocument();
});

test("/app без токена → редирект на /login", async () => {
  mockApi({});
  renderWithRouter(<App />, ["/app/calendar"]);
  expect(await screen.findByLabelText("Email")).toBeInTheDocument();
});
