import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useParams } from "react-router-dom";

import { api } from "../../api/client";
import type {
  BookingCreatedOut, PublicMasterOut, PublicServiceOut,
} from "../../api/types";
import { Empty } from "../../components/ui/Empty";
import { ChevronLeftIcon } from "../../components/ui/icons";
import { Skeleton } from "../../components/ui/Skeleton";
import { ServicesStep } from "./ServicesStep";
import { DateTimeStep } from "./DateTimeStep";
import { FormStep } from "./FormStep";
import { SuccessStep } from "./SuccessStep";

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
  const dirRef = useRef(1); // 1 — вперёд по воронке, -1 — назад (для анимаций переходов)

  function goBack() {
    dirRef.current = -1;
    if (step === "form") {
      setTime(null);
      setStep("datetime");
    } else if (step === "datetime") {
      setStep("services");
    }
  }

  useEffect(() => {
    let cancelled = false;
    setMaster(null);
    setNotFound(false);
    api<PublicMasterOut>(`/public/${slug}`, { auth: false })
      .then((m) => { if (!cancelled) setMaster(m); })
      .catch(() => { if (!cancelled) setNotFound(true); }); // сеть/прочее — тот же экран в MVP
    return () => { cancelled = true; };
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
      {(step === "datetime" || step === "form") && (
        <button
          type="button"
          onClick={goBack}
          className="flex items-center gap-1 text-sm text-secondary
            hover:text-foreground transition-colors mb-4"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          Назад
        </button>
      )}
      <p className="text-[11px] uppercase tracking-brand text-secondary mb-2">
        Шаг {stepNum} из 4
      </p>
      <h1 className="font-tenor text-display mb-8">
        {master.practice_name ?? master.slug}
      </h1>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 * dirRef.current }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 * dirRef.current }}
          transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
        >
          {step === "services" && (
            <ServicesStep
              services={master.services}
              onSelect={(s) => {
                dirRef.current = 1;
                setService(s);
                setTime(null);
                setStep("datetime");
              }}
            />
          )}
          {step === "datetime" && service && (
            <DateTimeStep
              slug={slug}
              service={service}
              date={date}
              time={time}
              onDate={(d) => {
                setDate(d);
                setTime(null);
              }}
              onTime={(t) => {
                dirRef.current = 1;
                setTime(t);
                setStep("form");
              }}
            />
          )}
          {step === "form" && service && time && (
            <FormStep
              slug={slug}
              service={service}
              date={date}
              time={time}
              onCreated={(b) => {
                dirRef.current = 1;
                setCreated(b);
                setStep("success");
              }}
            />
          )}
          {step === "success" && created && (
            <SuccessStep booking={created} date={date} time={time!} tz={master.timezone} />
          )}
        </motion.div>
      </AnimatePresence>
    </main>
  );
}
