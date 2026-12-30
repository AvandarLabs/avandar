/**
 * A broken draft names the page and the support address without changing it.
 */
import { expect, it } from "vitest";
import { SUPPORT_EMAIL } from "$/config/GlobalAppConfig";
import { render, screen } from "@/test-utils";
import { BrokenPageNotice } from "./BrokenPageNotice";

it("tells someone with an unreadable development page whom to email", () => {
  render(<BrokenPageNotice />);
  expect(
    screen.getByRole("heading", { name: "We can't open this page" }),
  ).toBeTruthy();
  expect(
    screen.getByText(
      `The page is damaged. Nothing was changed. Email ${SUPPORT_EMAIL}, and tell them the name of the page.`,
    ),
  ).toBeTruthy();
});
