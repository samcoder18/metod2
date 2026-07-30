import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { api, ApiError } from "../../api/client";
import type {
  BookingCreatedOut, PublicMasterOut, PublicServiceOut,
} from "../../api/types";
import { Empty } from "../../components/ui/Empty";
import { Skeleton } from "../../components/ui/Skeleton";
import { ServicesStep } from "./ServicesStep";

export type Step = "services" | "datetime" | "form" | "success";

export default function PublicMasterPage() {
  const { slug = "" } = useParams();
  const [master, setMaster] = useState<PublicMasterOut | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [step, setStep] = useState<Step>("services");
  const [service, setService] = useState<PublicServiceOut | null>(null);
  const [date, setDate] = useState<Date>(new Date());
  const [time, setTime] = useState<string | null>(null);
  const [created, setCreated] = useState<BookingCreatedOut | null>(null);

  useEffect(() => {
    api<PublicMasterOut>(`/public/${slug}`, { auth: false })
      .then(setMaster)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setNotFound(true);
        else setNotFound(true); // сеть/прочее — тот же экран в MVP
      });
  }, [slug]);

  if (notFound) {
    return (
      <main className="min-h-screen max-w-xl mx-auto px-4">
        <Empty text="Мастер не найден" />
      </main>
    );
  }
  if (!master) {
    return (
      <main className="min-h-screen max-w-xl mx-auto px-4 py-12">
        <Skeleton rows={4} />
      </main>
    );
  }

  const stepNum = { services: 1, datetime: 2, form: 3, success: 4 }[step];

  return (
    <main className="min-h-screen max-w-xl mx-auto px-4 py-12">
      <p className="text-[11px] uppercase tracking-[0.32em] text-secondary mb-2">
        Шаг {stepNum} из 4
      </p>
      <h1 className="font-tenor text-[clamp(2rem,6vw,3.5rem)] mb-8">
        {master.practice_name ?? master.slug}
      </h1>
      {step === "services" && (
        <ServicesStep
          services={master.services}
          onSelect={(s) => {
            setService(s);
            setTime(null);
            setStep("datetime");
          }}
        />
      )}
      {step === "datetime" && service && (
        <p>Шаг «Дата и время» появится в задаче 8</p>
      )}
    </main>
  );
}
