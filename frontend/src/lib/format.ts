/** Форматтеры. Даты из API — ISO UTC; показываем в таймзоне мастера. */

export function minutesToHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

export function formatPhone(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("8")) digits = digits.slice(1);
  if (digits.startsWith("7")) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  const p = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)];
  let out = "+7";
  if (p[0]) out += ` ${p[0]}`;
  if (p[1]) out += ` ${p[1]}`;
  if (p[2]) out += `-${p[2]}`;
  if (p[3]) out += `-${p[3]}`;
  return out;
}

/** "+7 900 111-11-11" → "+79001111111" (для API). */
export function phoneToApi(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("8")) digits = "7" + digits.slice(1);
  if (!digits.startsWith("7")) digits = "7" + digits;
  return `+${digits}`;
}

export function fmtPrice(rub: number): string {
  // toLocaleString("ru-RU") даёт неразрывный пробел (U+00A0) — нормализуем в обычный
  return `${rub.toLocaleString("ru-RU").replace(/\u00A0/g, " ")} ₽`;
}

export function fmtDateTime(isoUtc: string, tz: string): string {
  // Собираем из даты и времени вручную: ICU в разных версиях ставит
  // между ними то ",", то " в " — так вывод стабилен.
  return `${fmtDate(isoUtc, tz)}, ${fmtTime(isoUtc, tz)}`;
}

export function fmtDate(isoUtc: string, tz: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: tz,
  }).format(new Date(isoUtc));
}

export function fmtTime(isoUtc: string, tz: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
  }).format(new Date(isoUtc));
}

/** Локальная дата YYYY-MM-DD в таймзоне tz (для query date_from/date_to). */
export function toApiDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Русские плюрали: 1 — one, 2–4 — few, 5+ и 11–14 — many. */
export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
