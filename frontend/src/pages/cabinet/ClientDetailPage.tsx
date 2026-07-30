import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { api } from "../../api/client";
import type { ClientDetailOut } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { Badge, StatusBadge } from "../../components/ui/Badge";
import { BottomSheet } from "../../components/ui/BottomSheet";
import { Button } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/Skeleton";
import { Textarea } from "../../components/ui/Textarea";
import { useToast } from "../../components/ui/Toast";
import { fmtDate, fmtDateTime } from "../../lib/format";

export default function ClientDetailPage() {
  const { id = "" } = useParams();
  const { profile } = useAuth();
  const { toast } = useToast();
  const tz = profile?.timezone ?? "Europe/Moscow";
  const [client, setClient] = useState<ClientDetailOut | null>(null);
  const [tab, setTab] = useState<"history" | "notes">("history");
  const [noteOpen, setNoteOpen] = useState(false);
  const [text, setText] = useState("");
  const [flag, setFlag] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<ClientDetailOut>(`/me/clients/${id}`).then(setClient).catch(() => setClient(null));
  }, [id]);

  useEffect(load, [load]);

  async function saveNote(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/me/clients/${id}/notes`, {
        body: { text, flags: flag ? ["contraindication"] : [] },
      });
      toast("Заметка сохранена");
      setNoteOpen(false);
      setText("");
      setFlag(false);
      load();
    } catch {
      toast("Не удалось сохранить", "error");
    } finally {
      setBusy(false);
    }
  }

  if (!client) {
    return <Skeleton rows={4} />;
  }

  return (
    <div>
      <h1 className="font-tenor text-2xl mb-1">{client.name}</h1>
      <a href={`tel:${client.phone}`} className="text-accent block mb-1">{client.phone}</a>
      <p className="text-sm text-secondary mb-4">
        {client.telegram_connected ? "Telegram подключен" : "Telegram не подключен"}
      </p>
      <div className="flex border-b border-border mb-4">
        {(["history", "notes"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm border-b-2 -mb-px
              ${tab === t ? "border-accent" : "border-transparent text-secondary"}`}
          >
            {t === "history" ? "История" : "Заметки"}
          </button>
        ))}
      </div>
      {tab === "history" ? (
        client.history.length === 0 ? (
          <p className="text-secondary py-8">Записей не было</p>
        ) : (
          client.history.map((h) => (
            <div key={h.id} className="py-3 border-b border-border flex justify-between items-baseline">
              <div>
                <div>{h.service_name}</div>
                <div className="text-sm text-secondary">{fmtDateTime(h.starts_at, tz)}</div>
              </div>
              <StatusBadge status={h.status} />
            </div>
          ))
        )
      ) : (
        <div>
          <Button variant="ghost" className="mb-4" onClick={() => setNoteOpen(true)}>
            Добавить заметку
          </Button>
          {client.notes.map((n) => (
            <div key={n.id} className="py-3 border-b border-border">
              <div className="flex justify-between items-baseline">
                <span className="text-sm text-secondary">{fmtDate(n.created_at, tz)}</span>
                {n.flags.includes("contraindication") && (
                  <Badge colorClass="text-terra">Противопоказания</Badge>
                )}
              </div>
              <p className="mt-1">{n.text}</p>
            </div>
          ))}
        </div>
      )}
      <BottomSheet open={noteOpen} onClose={() => setNoteOpen(false)} title="Новая заметка">
        <form onSubmit={saveNote} className="space-y-3">
          <Textarea label="Заметка" required rows={4} value={text}
                    onChange={(e) => setText(e.target.value)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={flag} aria-label="Противопоказания"
                   onChange={(e) => setFlag(e.target.checked)}
                   className="w-4 h-4 accent-[#C9A24B]" />
            Противопоказания
          </label>
          <Button type="submit" loading={busy} className="w-full">Сохранить</Button>
        </form>
      </BottomSheet>
    </div>
  );
}
