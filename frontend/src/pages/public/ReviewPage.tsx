import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { api, ApiError } from "../../api/client";
import { Button } from "../../components/ui/Button";
import { Textarea } from "../../components/ui/Textarea";
import { StarIcon } from "../../components/ui/icons";

export default function ReviewPage() {
  const { token = "" } = useParams();
  const [form, setForm] = useState<{ master_name: string; already_submitted: boolean } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ master_name: string; already_submitted: boolean }>(`/public/review/${token}`, { auth: false })
      .then((f) => { if (!cancelled) setForm(f); })
      .catch(() => { if (!cancelled) setNotFound(true); });
    return () => { cancelled = true; };
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/public/review/${token}`, {
        body: { rating, text: text || null },
        auth: false,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError && err.detail === "review_already_submitted"
        ? "Отзыв уже отправлен."
        : "Не удалось отправить. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <main className="min-h-screen max-w-xl mx-auto px-4 py-12">
        <p className="font-cormorant italic text-2xl text-secondary py-16 text-center">
          Ссылка недействительна
        </p>
      </main>
    );
  }
  if (!form) return <main className="min-h-screen max-w-xl mx-auto px-4 py-12" />;
  return (
    <main className="min-h-screen max-w-xl mx-auto px-4 py-12">
      <h1 className="font-tenor text-2xl mb-6">Как прошёл визит в «{form.master_name}»?</h1>
      {done ? (
        <p className="font-cormorant italic text-2xl text-secondary py-8">
          Спасибо! Ваш отзыв появится после проверки мастером.
        </p>
      ) : form.already_submitted ? (
        <p className="font-cormorant italic text-2xl text-secondary py-8">
          Вы уже оставили отзыв.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="flex gap-2" role="radiogroup" aria-label="Оценка">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={String(n)}
                aria-pressed={rating >= n}
                onClick={() => setRating(n)}
                className={`w-10 h-10 transition-colors ${rating >= n ? "text-accent" : "text-border"}`}
              >
                <StarIcon className="w-8 h-8" />
              </button>
            ))}
          </div>
          <Textarea label="Отзыв (необязательно)" value={text}
                    onChange={(e) => setText(e.target.value)} />
          {error && <p className="text-terra text-sm">{error}</p>}
          <Button type="submit" loading={busy} disabled={rating === 0} className="w-full">
            Отправить
          </Button>
        </form>
      )}
    </main>
  );
}
