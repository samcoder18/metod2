import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";

const ERROR_TEXTS: Record<string, string> = {
  invalid_credentials: "Неверный email или пароль",
  email_taken: "Этот email уже зарегистрирован",
};

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // RequireAuth кладёт исходный путь в state.from — возвращаем туда после входа
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
    ?? "/app/calendar";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") await login(email, password);
      else await register(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? (ERROR_TEXTS[err.detail] ?? err.detail) : "Нет соединения");
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "w-full h-12 px-3 bg-surface border border-border rounded-sm text-foreground " +
    "focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-[360px]">
        <h1 className="font-tenor text-3xl mb-8 text-center">Запись</h1>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-[13px] text-secondary mb-1">Email</label>
            <input id="email" type="email" required value={email} className={inputCls}
                   onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="password" className="block text-[13px] text-secondary mb-1">Пароль</label>
            <input id="password" type="password" required minLength={mode === "register" ? 8 : undefined}
                   value={password} className={inputCls}
                   onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p role="alert" className="text-terra text-sm">{error}</p>}
          <button type="submit" disabled={busy}
                  className="w-full h-12 bg-accent text-on-accent rounded-sm uppercase text-xs tracking-[0.18em] disabled:opacity-50">
            {busy ? "…" : mode === "login" ? "Войти" : "Создать аккаунт"}
          </button>
        </form>
        <div className="mt-6 text-center text-sm">
          {mode === "login" ? (
            <button className="text-accent" onClick={() => setMode("register")}>Регистрация</button>
          ) : (
            <button className="text-accent" onClick={() => setMode("login")}>Уже есть аккаунт</button>
          )}
        </div>
        <p className="mt-8 text-center text-xs text-secondary">
          Забыли пароль? Напишите в поддержку: support@example.com
        </p>
      </div>
    </main>
  );
}
