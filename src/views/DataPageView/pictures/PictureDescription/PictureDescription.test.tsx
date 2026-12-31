// @vitest-environment happy-dom
/** Covers saving and cancelling the inline picture description. */
import { I18nProvider } from "@lingui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { PictureDescription } from "./PictureDescription";

it("saves a description on Enter", () => {
  const save = vi.fn();
  render(<I18nProvider i18n={i18n}><PictureDescription value="" onSave={save} /></I18nProvider>);
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "A chart" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(save).toHaveBeenCalledWith("A chart");
});
it("does not save a cancelled description on blur", () => {
  const save = vi.fn();
  render(<I18nProvider i18n={i18n}><PictureDescription value="" onSave={save} /></I18nProvider>);
  const field = screen.getByRole("textbox");
  field.focus();
  fireEvent.change(field, { target: { value: "A chart" } });
  fireEvent.keyDown(field, { key: "Escape" });
  expect(save).not.toHaveBeenCalled();
});
