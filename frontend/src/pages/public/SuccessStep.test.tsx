import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { renderWithRouter } from "../../test/utils";
import { SuccessStep } from "./SuccessStep";

const BOOKING = {
  manage_token: "tok-1",
  status: "pending",
  starts_at: "2026-08-03T07:00:00Z",
  service_name: "Массаж",
  practice_name: "Студия Анны",
};

async function clickAndReadIcs(booking = BOOKING) {
  const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:mock");
  window.URL.createObjectURL = createObjectURL;
  window.URL.revokeObjectURL = vi.fn();
  renderWithRouter(<SuccessStep booking={booking} tz="Europe/Moscow" />);
  await userEvent.click(screen.getByRole("button", { name: /Добавить в календарь/ }));
  expect(createObjectURL).toHaveBeenCalled();
  const blob = createObjectURL.mock.calls[0][0] as Blob;
  expect(blob.type).toBe("text/calendar");
  return blob.text();
}

it("генерирует .ics с UTC-временем и скачивает", async () => {
  const text = await clickAndReadIcs();
  expect(text).toContain("BEGIN:VCALENDAR");
  expect(text).toContain("SUMMARY:Массаж");
  expect(text).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
  expect(text).toContain("DTSTART:20260803T070000Z");
  expect(text).toContain("DTEND:20260803T080000Z");
});

it("экранирует спецсимволы в названии услуги (RFC 5545)", async () => {
  const text = await clickAndReadIcs({ ...BOOKING, service_name: "Массаж, спина; антистресс" });
  expect(text).toContain("SUMMARY:Массаж\\, спина\\; антистресс");
});
