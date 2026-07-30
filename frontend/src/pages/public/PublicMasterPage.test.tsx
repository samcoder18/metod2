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
  services: [
    { id: 1, name: "Классический", duration_min: 60, price_rub: 3000 },
    { id: 2, name: "Спортивный", duration_min: 90, price_rub: 4500 },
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
