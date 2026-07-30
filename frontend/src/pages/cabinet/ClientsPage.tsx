import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";

import { api } from "../../api/client";
import type { ClientListOut } from "../../api/types";
import { Button } from "../../components/ui/Button";
import { Empty } from "../../components/ui/Empty";
import { Input } from "../../components/ui/Input";
import { ClientListSkeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { fmtDate } from "../../lib/format";
import { useAuth } from "../../auth/AuthContext";

export default function ClientsPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get("query") ?? "");
  const [clients, setClients] = useState<ClientListOut[] | null>(null);

  const load = useCallback((q: string) => {
    setClients(null);
    api<ClientListOut[]>(`/me/clients${q ? `?query=${encodeURIComponent(q)}` : ""}`)
      .then(setClients)
      .catch(() => {
        setClients([]);
        toast("Не удалось загрузить клиентов", "error");
      });
  }, [toast]);

  useEffect(() => load(params.get("query") ?? ""), [load, params]);

  useEffect(() => setQuery(params.get("query") ?? ""), [params]);

  return (
    <div>
      <h1 className="font-tenor text-2xl mb-4">Клиенты</h1>
      <form
        className="flex gap-2 mb-4"
        onSubmit={(e) => {
          e.preventDefault();
          setParams(query ? { query } : {});
        }}
      >
        <Input label="Поиск" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button type="submit" variant="ghost" className="self-end">Найти</Button>
      </form>
      {clients === null ? (
        <ClientListSkeleton />
      ) : clients.length === 0 ? (
        <Empty text="Клиентов пока нет" />
      ) : (
        <motion.div
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
        >
          {clients.map((c) => (
            <motion.div
              key={c.id}
              variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
              transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
            >
              <Link to={`/app/clients/${c.id}`}
                    className="block py-3 border-b border-border">
                <div className="flex justify-between items-baseline">
                  <span>{c.name}</span>
                  <span className="text-sm text-secondary">
                    {c.visits} {plural(c.visits)}
                  </span>
                </div>
                <div className="text-sm text-secondary">
                  {c.last_visit
                    ? `Последний: ${fmtDate(c.last_visit, profile?.timezone ?? "Europe/Moscow")}`
                    : "Визитов не было"}
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}

function plural(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "визит";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "визита";
  return "визитов";
}
