/** Failed reads let the author retry without a browser reload. */
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { DataPageProblem } from "./DataPageProblem";

it("retries a failed draft read", () => {
  const retry = vi.fn();
  render(<DataPageProblem onRetry={retry} />);
  expect(screen.getByText("This page couldn't be loaded.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});
