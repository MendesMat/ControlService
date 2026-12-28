import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "./App";

// #141-T01
test("the start page shows the system name", () => {
  render(<App />);

  const heading = screen.getByRole("heading", { level: 1 });

  expect(heading.textContent).toBe("Control Service");
});
