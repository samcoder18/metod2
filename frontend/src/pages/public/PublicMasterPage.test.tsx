import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// utils.tsx регистрирует vi.mock("../api/client") — импортировать до страницы.
import { mockApi } from "../../test/utils";
import PublicMasterPage from "./PublicMasterPage";

const MASTER = {
  practice_name: "Студия Анны",
  slug: "anna",
  timezone: "Europe/Moscow",
  buffer_min: 15,
  photo_url: "/uploads/m1.webp",
  bio: "Сертифицированный массажист. Работаю с телом мягко и точно.",
  city: "Москва",
  experience_years: 8,
  rating_avg: 4.8,
  reviews_count: 12,
  services: [
    { id: 1, name: "Классический", duration_min: 60, price_rub: 3000, description: "Снимает напряжение" },
    { id: 2, name: "Спортивный", duration_min: 90, price_rub: 4500, description: null },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/anna"]}>
      <Routes>
        <Route path="/:slug" element={<PublicMasterPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockApi({
    "GET /public/anna/slots": { slots: ["10:00", "11:00"] },
    "GET /public/anna": MASTER,
  });
});

test("с шага даты/времени возвращает к списку услуг", async () => {
  renderPage();
  await userEvent.click(await screen.findByText("Классический"));
  expect(await screen.findByRole("button", { name: "10:00" })).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Назад" }));

  expect(await screen.findByText("Спортивный")).toBeInTheDocument();
});

test("с шага формы возвращает к выбору времени", async () => {
  renderPage();
  await userEvent.click(await screen.findByText("Классический"));
  await userEvent.click(await screen.findByRole("button", { name: "10:00" }));
  expect(await screen.findByLabelText("Имя")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Назад" }));

  await userEvent.click(await screen.findByRole("button", { name: "11:00" }));
  expect(await screen.findByLabelText("Имя")).toBeInTheDocument();
});

test("на шаге услуг кнопки «Назад» нет", async () => {
  renderPage();
  await screen.findByText("Классический");
  expect(screen.queryByRole("button", { name: "Назад" })).not.toBeInTheDocument();
});

test("показывает hero: фото, био, город, стаж, рейтинг", async () => {
  renderPage();
  expect(await screen.findByText("Сертифицированный массажист. Работаю с телом мягко и точно.")).toBeInTheDocument();
  expect(screen.getByText(/Москва/)).toBeInTheDocument();
  expect(screen.getByText(/8 лет/)).toBeInTheDocument();
  expect(screen.getByText(/4,8/)).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Студия Анны" })).toHaveAttribute("src", "/uploads/m1.webp");
});

test("показывает дефицит мест когда слотов мало", async () => {
  renderPage();
  await userEvent.click(await screen.findByText("Классический"));
  // мок slots: 2 слота → подпись «Осталось 2 места»
  expect(await screen.findByText(/Осталось 2 места/)).toBeInTheDocument();
});

test("показывает опубликованные отзывы на шаге услуг", async () => {
  // «GET /public/anna/reviews» до «GET /public/anna»: mockApi матчит по startsWith.
  mockApi({
    "GET /public/anna/reviews": [
      { name: "Анна С.", rating: 5, text: "Чудесно!", created_at: "2026-08-01T10:00:00Z" },
    ],
    "GET /public/anna/slots": { slots: ["10:00", "11:00"] },
    "GET /public/anna": MASTER,
  });
  renderPage();
  expect(await screen.findByText("Анна С.")).toBeInTheDocument();
  expect(screen.getByText("★★★★★")).toBeInTheDocument();
  expect(screen.getByText("Чудесно!")).toBeInTheDocument();
});

test("без отзывов блок не рендерится", async () => {
  mockApi({
    "GET /public/anna/reviews": [],
    "GET /public/anna/slots": { slots: ["10:00", "11:00"] },
    "GET /public/anna": MASTER,
  });
  renderPage();
  await screen.findByText("Классический");
  expect(screen.queryByText("Отзывы")).not.toBeInTheDocument();
});

test("описание услуги раскрывается по кнопке «подробнее»", async () => {
  renderPage();
  await screen.findByText("Классический");
  expect(screen.queryByText("Снимает напряжение")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /подробнее/i }));
  expect(await screen.findByText("Снимает напряжение")).toBeInTheDocument();
});
