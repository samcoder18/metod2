import { api, clearTokens, setTokens } from "./client";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  clearTokens();
  vi.restoreAllMocks();
});

test("GET с токеном: заголовок Authorization, ответ распарсен", async () => {
  setTokens("acc", "ref");
  const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    jsonResponse(200, { id: 1, email: "m@example.com" }),
  );
  const out = await api<{ id: number }>("/me");
  expect(out.id).toBe(1);
  const [url, init] = spy.mock.calls[0];
  expect(url).toBe("/me");
  expect((init?.headers as Record<string, string>)["Authorization"]).toBe("Bearer acc");
});

test("POST сериализует body и ставит Content-Type", async () => {
  const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(201, {}));
  await api("/auth/login", { body: { email: "a@b.c", password: "x" }, auth: false });
  const [, init] = spy.mock.calls[0];
  expect(init?.method).toBe("POST");
  expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  expect(init?.body).toBe(JSON.stringify({ email: "a@b.c", password: "x" }));
});

test("ошибка: ApiError со строковым detail", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(409, { detail: "slug_taken" }));
  await expect(api("/me/profile", { method: "PATCH", body: {} })).rejects.toMatchObject({
    status: 409,
    detail: "slug_taken",
  });
});

test("ошибка: pydantic-массив detail нормализуется в строку", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    jsonResponse(422, { detail: [{ msg: "field required" }] }),
  );
  await expect(api("/x")).rejects.toMatchObject({ status: 422, detail: "field required" });
});

test("401 → один refresh → повтор запроса", async () => {
  setTokens("old", "ref");
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    if (u.endsWith("/auth/refresh")) {
      return jsonResponse(200, { access_token: "new", refresh_token: "ref2" });
    }
    const auth = (init?.headers as Record<string, string>)?.["Authorization"];
    return auth === "Bearer new"
      ? jsonResponse(200, { ok: true })
      : jsonResponse(401, { detail: "unauthorized" });
  });
  const out = await api<{ ok: boolean }>("/me");
  expect(out.ok).toBe(true);
  expect(spy.mock.calls.filter((c) => String(c[0]).endsWith("/auth/refresh"))).toHaveLength(1);
});

test("204 → undefined без парсинга тела", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
  await expect(api("/me/services/1", { method: "DELETE" })).resolves.toBeUndefined();
});
