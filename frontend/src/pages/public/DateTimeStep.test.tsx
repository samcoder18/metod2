import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// utils.tsx регистрирует vi.mock("../api/client") — импортировать до App,
// чтобы мок применился к модулю до его первой загрузки.
import { mockApi, renderWithRouter } from "../../test/utils";
import { ApiError } from "../../api/client";
import App from "../../App";
import { toApiDate } from "../../lib/format";

const MASTER = {
  practice_name: "Студия Анны",
  slug: "anna",
  timezone: "Europe/Moscow",
  buffer_min: 10,
  services: [{ id: 1, name: "Массаж", duration_min: 60, price_rub: 3000 }],
};

function todayApi(): string {
  return toApiDate(new Date());
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("слоты загружаются для выбранной даты и отображаются пилюлями", async () => {
  mockApi({
    "GET /public/anna/slots": { date: todayApi(), slots: ["10:00", "11:00"] },
    "GET /public/anna": MASTER,
  });
  renderWithRouter(<App />, ["/anna"]);
  await userEvent.click(await screen.findByText("Массаж"));
  expect(await screen.findByRole("button", { name: "10:00" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "11:00" })).toBeInTheDocument();
});

test("нет слотов: «На этот день мест нет»", async () => {
  mockApi({
    "GET /public/anna/slots": { date: todayApi(), slots: [] },
    "GET /public/anna": MASTER,
  });
  renderWithRouter(<App />, ["/anna"]);
  await userEvent.click(await screen.findByText("Массаж"));
  expect(await screen.findByText("На этот день мест нет")).toBeInTheDocument();
});

test("ошибка сети при загрузке слотов → «На этот день мест нет»", async () => {
  mockApi({
    "GET /public/anna/slots": new ApiError(500, "boom"),
    "GET /public/anna": MASTER,
  });
  renderWithRouter(<App />, ["/anna"]);
  await userEvent.click(await screen.findByText("Массаж"));
  expect(await screen.findByText("На этот день мест нет")).toBeInTheDocument();
});

test("выбор слота ведёт на форму (шаг 3)", async () => {
  mockApi({
    "GET /public/anna/slots": { date: todayApi(), slots: ["10:00"] },
    "GET /public/anna": MASTER,
  });
  renderWithRouter(<App />, ["/anna"]);
  await userEvent.click(await screen.findByText("Массаж"));
  await userEvent.click(await screen.findByRole("button", { name: "10:00" }));
  expect(await screen.findByText("Шаг 3 из 4")).toBeInTheDocument();
});
