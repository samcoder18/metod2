import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { BookingOut } from "../../api/types";
import { BookingCard } from "./BookingCard";
import { BottomSheet } from "./BottomSheet";
import { CalendarStrip } from "./CalendarStrip";
import { SlotPill } from "./SlotPill";

const TZ = "Europe/Moscow";

test("SlotPill: выбранная — заливка, disabled — приглушённая", async () => {
  const onSelect = vi.fn();
  render(
    <div>
      <SlotPill time="10:00" selected onSelect={onSelect} />
      <SlotPill time="10:30" selected={false} onSelect={onSelect} />
      <SlotPill time="11:00" selected={false} disabled onSelect={onSelect} />
    </div>,
  );
  expect(screen.getByRole("button", { name: "10:00" })).toHaveClass("bg-accent");
  await userEvent.click(screen.getByRole("button", { name: "10:30" }));
  expect(onSelect).toHaveBeenCalledWith("10:30");
  expect(screen.getByRole("button", { name: "11:00" })).toBeDisabled();
});

const BOOKING: BookingOut = {
  id: 1,
  starts_at: "2026-08-03T07:00:00Z", // 10:00 МСК
  status: "pending",
  source: "self",
  client: { id: 1, name: "Анна", phone: "+79001111111" },
  service: { id: 1, name: "Массаж", duration_min: 60 },
};

test("BookingCard: время, имя, услуга, статус", async () => {
  const onClick = vi.fn();
  render(<BookingCard booking={BOOKING} tz={TZ} onClick={onClick} />);
  expect(screen.getByText("10:00")).toBeInTheDocument();
  expect(screen.getByText("Анна")).toBeInTheDocument();
  expect(screen.getByText("Массаж")).toBeInTheDocument();
  expect(screen.getByText("Заявка")).toBeInTheDocument();
  await userEvent.click(screen.getByText("Анна"));
  expect(onClick).toHaveBeenCalledWith(BOOKING);
});

test("BookingCard: кликабельная карточка — это button с доступным именем", () => {
  render(<BookingCard booking={BOOKING} tz={TZ} onClick={() => {}} />);
  expect(screen.getByRole("button", { name: /анна/i })).toBeInTheDocument();
});

test("BookingCard: карточка без onClick не является кнопкой", () => {
  render(<BookingCard booking={BOOKING} tz={TZ} />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test("CalendarStrip: 14 дней, выбор дня", async () => {
  const onSelect = vi.fn();
  const today = new Date(2026, 7, 1); // 1 августа 2026
  render(<CalendarStrip startDate={today} days={14} selected={today} onSelect={onSelect} />);
  const buttons = screen.getAllByRole("button");
  expect(buttons).toHaveLength(14);
  await userEvent.click(buttons[2]);
  expect(onSelect).toHaveBeenCalledWith(new Date(2026, 7, 3));
});

test("BottomSheet: рендер детей и закрытие по оверлею", async () => {
  const onClose = vi.fn();
  render(
    <BottomSheet open onClose={onClose} title="Детали">
      <p>Содержимое</p>
    </BottomSheet>,
  );
  expect(screen.getByText("Содержимое")).toBeInTheDocument();
  await userEvent.click(screen.getByTestId("sheet-overlay"));
  expect(onClose).toHaveBeenCalled();
});

test("BottomSheet: закрыт — ничего не рендерит", () => {
  render(<BottomSheet open={false} onClose={() => {}} title="x"><p>y</p></BottomSheet>);
  expect(screen.queryByText("y")).not.toBeInTheDocument();
});
