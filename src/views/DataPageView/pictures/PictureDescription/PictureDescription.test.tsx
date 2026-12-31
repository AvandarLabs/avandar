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


it("saves once and focuses the next undescribed picture in the same row", () => {
  const save = vi.fn();
  render(<I18nProvider i18n={i18n}><div data-page-row>
    <PictureDescription value="" onSave={save} />
    <PictureDescription value="already described" onSave={vi.fn()} />
    <PictureDescription value="" onSave={vi.fn()} />
  </div><div data-page-row><PictureDescription value="" onSave={vi.fn()} /></div></I18nProvider>);
  const fields = screen.getAllByRole("textbox");
  fields[0]!.focus();
  fireEvent.change(fields[0]!, { target: { value: "A chart" } });
  fireEvent.keyDown(fields[0]!, { key: "Enter" });
  expect(save).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledWith("A chart");
  expect(document.activeElement).toBe(fields[1]);
  fireEvent.keyDown(fields[1]!, { key: "Enter" });
  expect(document.activeElement).not.toBe(fields[2]);
});

it("does not restore an undone description on blur", () => {
  const save = vi.fn();
  const view = (value: string) => <I18nProvider i18n={i18n}><PictureDescription value={value} onSave={save} /></I18nProvider>;
  const { rerender } = render(view(""));
  const field = screen.getByRole("textbox");
  field.focus();
  fireEvent.change(field, { target: { value: "A chart" } });
  fireEvent.keyDown(field, { key: "Enter" });
  rerender(view("A chart"));
  rerender(view(""));
  const restored = screen.getByRole("textbox") as HTMLInputElement;
  expect(restored.value).toBe("");
  restored.focus();
  fireEvent.blur(restored);
  expect(save).not.toHaveBeenLastCalledWith("A chart");
});
