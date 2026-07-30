import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import * as icons from "./icons";
import { CalendarIcon } from "./icons";

describe("icons", () => {
  it("рендерит svg с переданным className", () => {
    const { container } = render(<CalendarIcon className="w-5 h-5" />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveClass("w-5", "h-5");
  });

  it("все иконки aria-hidden", () => {
    for (const Icon of Object.values(icons)) {
      const { container } = render(<Icon />);
      expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });
});
