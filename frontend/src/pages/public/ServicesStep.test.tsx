import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// utils.tsx регистрирует vi.mock("../api/client") — импортировать до App,
// чтобы мок применился к модулю до его первой загрузки.
import { mockApi, renderWithRouter } from "../../test/utils";
import { ApiError } from "../../api/client";
import App from "../../App";

const MASTER = {
  practice_name: "Студия Анны",
  slug: "anna",
  timezone: "Europe/Moscow",
  buffer_min: 10,
  services: [
    { id: 1, name: "Классический массаж", duration_min: 60, price_rub: 3000 },
    { id: 2, name: "Спортивный массаж", duration_min: 90, price_rub: 4500 },
  ],
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("экран услуг: название практики, список услуг, шаг 1 из 4", async () => {
  mockApi({ "GET /public/anna": MASTER });
  renderWithRouter(<App />, ["/anna"]);
  expect(await screen.findByText("Студия Анны")).toBeInTheDocument();
  expect(screen.getByText("Шаг 1 из 4")).toBeInTheDocument();
  expect(screen.getByText("Классический массаж")).toBeInTheDocument();
  expect(screen.getByText("60 мин")).toBeInTheDocument();
  expect(screen.getByText("3 000 ₽")).toBeInTheDocument();
});

test("выбор услуги ведёт на шаг даты", async () => {
  mockApi({
    "GET /public/anna/slots": { date: "2026-08-01", slots: [] },
    "GET /public/anna": MASTER,
  });
  renderWithRouter(<App />, ["/anna"]);
  await userEvent.click(await screen.findByText("Классический массаж"));
  expect(await screen.findByText("Шаг 2 из 4")).toBeInTheDocument();
});

test("404: мастер не найден", async () => {
  mockApi({ "GET /public/nope": new ApiError(404, "master_not_found") });
  renderWithRouter(<App />, ["/nope"]);
  expect(await screen.findByText("Мастер не найден")).toBeInTheDocument();
});

test("мастер без услуг: запись недоступна", async () => {
  mockApi({ "GET /public/anna": { ...MASTER, services: [] } });
  renderWithRouter(<App />, ["/anna"]);
  expect(await screen.findByText("Запись временно недоступна")).toBeInTheDocument();
});
