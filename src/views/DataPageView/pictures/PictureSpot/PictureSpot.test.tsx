import { I18nProvider } from "@lingui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { PictureSpot } from "./PictureSpot";

it("opens a file chooser and shows a refusal in the spot", () => {
  const choose = vi.fn();
  render(
    <I18nProvider i18n={i18n}>
      <PictureSpot
        onChoose={choose}
        upload={{ status: "refused", reason: "wrong_type" }}
      />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /choose a picture/i }));
  expect(choose).toHaveBeenCalledOnce();
  expect(screen.getByText("Use a PNG, JPEG or WebP picture")).toBeTruthy();
});

it("explains why an unavailable spot is disabled", () => {
  render(
    <I18nProvider i18n={i18n}>
      <PictureSpot onChoose={() => {}} unavailable="workspace" />
    </I18nProvider>,
  );
  expect(
    screen.getByRole("button", { name: /choose a picture/i }),
  ).toBeDisabled();
  expect(
    screen.getByText(
      "Pictures can be added once the page is saved in a workspace.",
    ),
  ).toBeTruthy();
});

it("prompts the user to drop a file while it is held over the spot", () => {
  render(
    <I18nProvider i18n={i18n}>
      <PictureSpot onChoose={() => {}} isDropTarget isLeftBehind />
    </I18nProvider>,
  );
  expect(screen.getByText("Drop to add")).toBeTruthy();
});

it("offers a retry for a failed upload without nesting buttons", () => {
  const retry = vi.fn();
  render(
    <I18nProvider i18n={i18n}>
      <PictureSpot
        onChoose={() => {}}
        onRetry={retry}
        upload={{ status: "failed" }}
      />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});

it.each([
  ["wrong_type", "Use a PNG, JPEG or WebP picture"],
  ["too_large", "This picture is too large. Use one under 50 MB"],
  ["unreadable", "We couldn't read this picture. Try another one"],
] as const)(
  "keeps the chooser available for the %s refusal",
  (reason, message) => {
    const choose = vi.fn();
    render(
      <I18nProvider i18n={i18n}>
        <PictureSpot onChoose={choose} upload={{ status: "refused", reason }} />
      </I18nProvider>,
    );
    expect(screen.getByText(message)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /choose a picture/i }));
    expect(choose).toHaveBeenCalledOnce();
  },
);

it("explains why the desktop spot is disabled", () => {
  render(
    <I18nProvider i18n={i18n}>
      <PictureSpot onChoose={() => {}} unavailable="desktop" />
    </I18nProvider>,
  );
  expect(
    screen.getByRole("button", { name: /choose a picture/i }),
  ).toBeDisabled();
  expect(
    screen.getByText(
      "Add pictures in your browser. They show up here as descriptions.",
    ),
  ).toBeTruthy();
});
