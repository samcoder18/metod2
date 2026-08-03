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

it("генерирует .ics и скачивает", async () => {
  const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:mock");
  const revokeObjectURL = vi.fn();
  window.URL.createObjectURL = createObjectURL;
  window.URL.revokeObjectURL = revokeObjectURL;
  renderWithRouter(
    <SuccessStep
      booking={BOOKING}
      date={new Date("2026-08-03T00:00:00")}
      time="10:00"
      tz="Europe/Moscow"
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: /Добавить в календарь/ }));
  expect(createObjectURL).toHaveBeenCalled();
  const blob = createObjectURL.mock.calls[0][0] as Blob;
  expect(blob.type).toBe("text/calendar");
  const text = await blob.text();
  expect(text).toContain("BEGIN:VCALENDAR");
  expect(text).toContain("SUMMARY:Массаж");
});
