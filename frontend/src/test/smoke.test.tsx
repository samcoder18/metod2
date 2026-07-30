import { render, screen } from "@testing-library/react";

function Probe() {
  return <button className="bg-accent text-on-accent">Записаться</button>;
}

test("testing library работает", () => {
  render(<Probe />);
  expect(screen.getByRole("button", { name: "Записаться" })).toBeInTheDocument();
});
