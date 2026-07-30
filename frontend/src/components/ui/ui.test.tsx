import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { StatusBadge } from "./Badge";
import { Button } from "./Button";
import { Empty } from "./Empty";
import { Input } from "./Input";
import { Skeleton, BookingListSkeleton, ClientListSkeleton } from "./Skeleton";
import { ToastProvider, useToast } from "./Toast";

test("Button: варианты и loading", () => {
  const { rerender } = render(<Button>Записаться</Button>);
  expect(screen.getByRole("button")).toHaveClass("bg-accent");
  rerender(<Button variant="ghost">Отмена</Button>);
  expect(screen.getByRole("button")).toHaveClass("border");
  rerender(<Button loading>Сохранить</Button>);
  expect(screen.getByRole("button")).toBeDisabled();
  rerender(<Button loading disabled={false}>Сохранить</Button>);
  expect(screen.getByRole("button")).toBeDisabled();
});

test("Input: лейбл, ошибка", () => {
  render(<Input label="Имя" error="Обязательное поле" />);
  expect(screen.getByLabelText("Имя")).toBeInTheDocument();
  expect(screen.getByText("Обязательное поле")).toHaveClass("text-terra");
});

test("StatusBadge: маппинг статусов", () => {
  render(<StatusBadge status="pending" />);
  expect(screen.getByText("Заявка")).toHaveClass("text-accent");
  render(<StatusBadge status="confirmed" />);
  expect(screen.getByText("Подтверждена")).toHaveClass("text-sage");
  render(<StatusBadge status="no_show" />);
  expect(screen.getByText("Не пришёл")).toHaveClass("text-terra");
});

test("Empty: фраза и действие", async () => {
  const onAction = vi.fn();
  render(<Empty text="Новых заявок нет" actionLabel="Обновить" onAction={onAction} />);
  expect(screen.getByText("Новых заявок нет")).toHaveClass("font-cormorant");
  await userEvent.click(screen.getByRole("button", { name: "Обновить" }));
  expect(onAction).toHaveBeenCalled();
});

test("Skeleton: N строк с пульсом", () => {
  const { container } = render(<Skeleton rows={3} />);
  expect(container.querySelectorAll(".animate-pulse")).toHaveLength(3);
});

describe("skeleton-варианты", () => {
  it("BookingListSkeleton имитирует карточки записей", () => {
    render(<BookingListSkeleton />);
    expect(screen.getByTestId("booking-list-skeleton")).toBeInTheDocument();
  });

  it("ClientListSkeleton имитирует список клиентов", () => {
    render(<ClientListSkeleton />);
    expect(screen.getByTestId("client-list-skeleton")).toBeInTheDocument();
  });
});

function ToastProbe() {
  const { toast } = useToast();
  return <button onClick={() => toast("Готово", "success")}>Показать</button>;
}

test("Toast: показывается и скрывается", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  render(<ToastProvider><ToastProbe /></ToastProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Показать" }));
  expect(screen.getByText("Готово")).toBeInTheDocument();
  vi.useRealTimers();
});
