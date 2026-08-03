import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useOutletContext } from "react-router-dom";

import { apiMock, mockApi, renderWithRouter } from "../../test/utils";
import { AuthProvider } from "../../auth/AuthContext";
import App from "../../App";
import CabinetLayout, { type CabinetOutletContext } from "./CabinetLayout";

const MASTER = {
  id: 1, email: "m@example.com", practice_name: "Студия", slug: "anna",
  timezone: "Europe/Moscow", default_duration_min: 60, buffer_min: 10,
  telegram_connected: false,
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  localStorage.setItem("bp_access_token", "a");
  localStorage.setItem("bp_refresh_token", "r");
});

test("навигация: 5 пунктов, бейдж pending на «Заявках»", async () => {
  mockApi({
    "GET /me/bookings": [
      { id: 1, starts_at: "2026-08-03T07:00:00Z", status: "pending", source: "self",
        client: { id: 1, name: "Анна", phone: "+7900" },
        service: { id: 1, name: "Массаж", duration_min: 60 } },
      { id: 2, starts_at: "2026-08-03T08:00:00Z", status: "pending", source: "self",
        client: { id: 2, name: "Борис", phone: "+7901" },
        service: { id: 1, name: "Массаж", duration_min: 60 } },
    ],
    "GET /me/free-windows": { date: "2026-08-03", windows: [] },
    "GET /me": MASTER,
  });
  renderWithRouter(<App />, ["/app/calendar"]);
  for (const name of ["Обзор", "Календарь", "Заявки", "Клиенты", "Настройки"]) {
    // десктопный sidebar и мобильный bottom-nav рендерятся одновременно (jsdom не скрывает)
    expect((await screen.findAllByRole("link", { name: new RegExp(name) })).length).toBeGreaterThan(0);
  }
  expect((await screen.findAllByText("2")).length).toBeGreaterThan(0);
});

test("показывает иконки в навигации и профиль мастера внизу sidebar", async () => {
  mockApi({ "GET /me/bookings": [], "GET /me/free-windows": { date: "2026-08-03", windows: [] }, "GET /me": MASTER });
  renderWithRouter(<App />, ["/app/calendar"]);
  const sidebar = await screen.findByTestId("sidebar");
  expect(within(sidebar).getByTestId("nav-icon-calendar")).toBeInTheDocument();
  expect(within(sidebar).getByTestId("sidebar-profile")).toBeInTheDocument();
});

test("мастер без slug → редирект на онбординг", async () => {
  mockApi({ "GET /me": { ...MASTER, slug: null, practice_name: null } });
  renderWithRouter(<App />, ["/app/calendar"]);
  expect(await screen.findByText("Шаг 1 из 3")).toBeInTheDocument();
});

function RefreshProbe() {
  const { refreshPending } = useOutletContext<CabinetOutletContext>();
  return <button onClick={refreshPending}>обновить</button>;
}

test("обновляет счётчик заявок по запросу из дочерней страницы", async () => {
  let pending = [{ id: 1 }, { id: 2 }];
  apiMock.mockImplementation(async (path: string) => {
    if (path.startsWith("/me/bookings")) return pending;
    if (path === "/me") return MASTER;
    throw new Error(`unexpected ${path}`);
  });
  render(
    <MemoryRouter initialEntries={["/app/requests"]}>
      <AuthProvider>
        <Routes>
          <Route path="/app" element={<CabinetLayout />}>
            <Route path="requests" element={<RefreshProbe />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  expect((await screen.findAllByText("2")).length).toBeGreaterThan(0);

  pending = [];
  await userEvent.click(screen.getByText("обновить"));

  await waitFor(() => {
    expect(screen.queryByText("2")).not.toBeInTheDocument();
  });
});
