import { fmtDate, fmtDateTime, fmtPrice, formatPhone, minutesToHHMM } from "./format";

test("minutesToHHMM", () => {
  expect(minutesToHHMM(600)).toBe("10:00");
  expect(minutesToHHMM(0)).toBe("00:00");
  expect(minutesToHHMM(1439)).toBe("23:59");
});

test("formatPhone — маска +7", () => {
  expect(formatPhone("+79001111111")).toBe("+7 900 111-11-11");
  expect(formatPhone("89001111111")).toBe("+7 900 111-11-11");
  expect(formatPhone("+7 900 111")).toBe("+7 900 111");
});

test("fmtPrice", () => {
  expect(fmtPrice(3000)).toBe("3 000 ₽");
});

test("fmtDateTime в таймзоне мастера", () => {
  // 07:00 UTC = 10:00 МСК
  expect(fmtDateTime("2026-08-03T07:00:00Z", "Europe/Moscow")).toBe("3 августа, 10:00");
});

test("fmtDate без времени", () => {
  expect(fmtDate("2026-08-03T07:00:00Z", "Europe/Moscow")).toBe("3 августа");
});
