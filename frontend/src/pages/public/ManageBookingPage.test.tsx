import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// utils.tsx регистрирует vi.mock("../api/client") — импортировать до App,
// чтобы мок применился к модулю до его первой загрузки.
import { mockApi, renderWithRouter } from "../../test/utils";
import { ApiError } from "../../api/client";
import App from "../../App";

const BOOKING = {
  practice_name: "Студия Анны",
  service_name: "Массаж",
  starts_at: "2026-08-03T07:00:00Z", // 10:00 МСК
  status: "confirmed",
  client_name: "Анна",
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("просмотр записи: услуга, дата, время, статус", async () => {
  mockApi({ "GET /public/booking/tok-1": BOOKING });
  renderWithRouter(<App />, ["/booking/tok-1"]);
  expect(await screen.findByText("Массаж")).toBeInTheDocument();
  expect(screen.getByText(/3 августа, 10:00/)).toBeInTheDocument();
  expect(screen.getByText("Подтверждена")).toBeInTheDocument();
});

test("отмена записи → статус Отменена, кнопка исчезает", async () => {
  mockApi({
    "GET /public/booking/tok-1": BOOKING,
    "POST /public/booking/tok-1/cancel": { ...BOOKING, status: "cancelled" },
  });
  renderWithRouter(<App />, ["/booking/tok-1"]);
  await userEvent.click(await screen.findByRole("button", { name: "Отменить запись" }));
  expect(await screen.findByText("Отменена")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Отменить запись" })).not.toBeInTheDocument();
});

test("409 при повторной отмене → текст «уже неактивна»", async () => {
  mockApi({
    "GET /public/booking/tok-1": BOOKING,
    "POST /public/booking/tok-1/cancel": new ApiError(409, "invalid_status"),
  });
  renderWithRouter(<App />, ["/booking/tok-1"]);
  await userEvent.click(await screen.findByRole("button", { name: "Отменить запись" }));
  expect(await screen.findByText(/уже неактивна/i)).toBeInTheDocument();
});

test("сетевая ошибка → не «не найдена», а «не удалось загрузить»", async () => {
  mockApi({ "GET /public/booking/tok-1": new ApiError(500, "boom") });
  renderWithRouter(<App />, ["/booking/tok-1"]);
  expect(await screen.findByText(/не удалось загрузить/i)).toBeInTheDocument();
  expect(screen.queryByText("Запись не найдена")).not.toBeInTheDocument();
});

test("плохой токен → «Запись не найдена»", async () => {
  mockApi({ "GET /public/booking/nope": new ApiError(404, "booking_not_found") });
  renderWithRouter(<App />, ["/booking/nope"]);
  expect(await screen.findByText("Запись не найдена")).toBeInTheDocument();
});
