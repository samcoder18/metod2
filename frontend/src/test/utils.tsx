import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import { api } from "../api/client";

vi.mock("../api/client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("../api/client")>();
  return { ...mod, api: vi.fn() };
});

export const apiMock = vi.mocked(api);

/** handlers: ключ "GET /me" (method + префикс пути), значение — ответ или ApiError. */
export function mockApi(handlers: Record<string, unknown>) {
  apiMock.mockImplementation((path: string, options?: { method?: string; body?: unknown }) => {
    const method = options?.method ?? (options?.body === undefined ? "GET" : "POST");
    for (const [key, value] of Object.entries(handlers)) {
      const [m, p] = key.split(" ", 2);
      if (method === m && path.startsWith(p)) {
        if (value instanceof Error) return Promise.reject(value);
        return Promise.resolve(value as never);
      }
    }
    return Promise.reject(new Error(`unexpected ${method} ${path}`));
  });
}

export function renderWithRouter(ui: React.ReactElement, initialEntries: string[] = ["/"]) {
  return render(<MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>);
}
