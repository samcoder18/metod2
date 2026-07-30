import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// utils.tsx регистрирует vi.mock("../api/client") — импортировать до App,
// чтобы мок применился к модулю до его первой загрузки.
import { apiMock, mockApi, renderWithRouter } from "../../test/utils";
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

async function reachForm() {
  renderWithRouter(<App />, ["/anna"]);
  await userEvent.click(await screen.findByText("Массаж"));
  await userEvent.click(await screen.findByRole("button", { name: "10:00" }));
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

test("без согласия кнопка disabled; успешная запись → экран успеха с Telegram-ссылкой", async () => {
  mockApi({
    "GET /public/anna/slots": { date: toApiDate(new Date()), slots: ["10:00"] },
    "GET /public/anna": MASTER,
    "POST /public/anna/bookings": {
      manage_token: "tok-1", status: "pending",
      starts_at: "2026-08-03T07:00:00Z", service_name: "Массаж",
      practice_name: "Студия Анны",
    },
  });
  await reachForm();
  const submit = screen.getByRole("button", { name: "Записаться" });
  expect(submit).toBeDisabled();
  await userEvent.type(screen.getByLabelText("Имя"), "Анна");
  await userEvent.type(screen.getByLabelText("Телефон"), "9001111111");
  expect(screen.getByLabelText("Телефон")).toHaveValue("+7 900 111-11-11");
  await userEvent.click(screen.getByRole("checkbox"));
  expect(submit).toBeEnabled();
  await userEvent.click(submit);
  expect(await screen.findByText("Ждём вас")).toBeInTheDocument();
  const tg = screen.getByRole("link", { name: /Telegram/i });
  expect(tg).toHaveAttribute("href", "https://t.me/booking_platform_dev_bot?start=b_tok-1");
  // honeypot ушёл пустым
  const body = apiMock.mock.calls.find(([p]) => p.includes("/bookings"))?.[1]?.body as Record<string, unknown>;
  expect(body.website).toBe("");
  expect(body.phone).toBe("+79001111111");
  expect(body.consent_pdn).toBe(true);
});

test("409: слот занят — текст ошибки", async () => {
  mockApi({
    "GET /public/anna/slots": { date: toApiDate(new Date()), slots: ["10:00"] },
    "GET /public/anna": MASTER,
    "POST /public/anna/bookings": new ApiError(409, "slot_unavailable"),
  });
  await reachForm();
  await userEvent.type(screen.getByLabelText("Имя"), "Анна");
  await userEvent.type(screen.getByLabelText("Телефон"), "9001111111");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Записаться" }));
  expect(await screen.findByText(/уже занято/i)).toBeInTheDocument();
});

test("429: rate-limit — текст ошибки", async () => {
  mockApi({
    "GET /public/anna/slots": { date: toApiDate(new Date()), slots: ["10:00"] },
    "GET /public/anna": MASTER,
    "POST /public/anna/bookings": new ApiError(429, "rate_limited"),
  });
  await reachForm();
  await userEvent.type(screen.getByLabelText("Имя"), "Анна");
  await userEvent.type(screen.getByLabelText("Телефон"), "9001111111");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Записаться" }));
  expect(await screen.findByText(/слишком много попыток/i)).toBeInTheDocument();
});
