import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { render } from "@testing-library/react";

// utils.tsx регистрирует vi.mock("../api/client") — импортировать до ReviewPage,
// чтобы мок применился к модулю до его первой загрузки.
import { mockApi } from "../../test/utils";
import { ApiError } from "../../api/client";
import ReviewPage from "./ReviewPage";

function renderPage(entry: string, path = "/:slug/review/:token") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path={path} element={<ReviewPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

test("показывает форму и отправляет отзыв", async () => {
  mockApi({
    "GET /public/review/tok1": { master_name: "Студия Анны", already_submitted: false },
    "POST /public/review/tok1": { id: 1 },
  });
  renderPage("/anna/review/tok1");
  expect(await screen.findByText(/Студия Анны/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "5" }));
  await userEvent.type(screen.getByLabelText(/Отзыв/), "Отлично!");
  await userEvent.click(screen.getByRole("button", { name: "Отправить" }));
  expect(await screen.findByText(/Спасибо/)).toBeInTheDocument();
});

test("показывает «уже отправлено»", async () => {
  mockApi({
    "GET /public/review/tok1": { master_name: "Студия", already_submitted: true },
  });
  renderPage("/anna/review/tok1");
  expect(await screen.findByText(/уже оставили отзыв/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Отправить" })).not.toBeInTheDocument();
});

test("невалидный токен → 404-состояние", async () => {
  mockApi({ "GET /public/review/bad": new ApiError(404, "review_not_found") });
  renderPage("/anna/review/bad");
  expect(await screen.findByText(/Ссылка недействительна/)).toBeInTheDocument();
});
