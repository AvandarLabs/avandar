// @vitest-environment happy-dom
/** Covers saving and cancelling the inline picture description. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { PictureDescription } from "./PictureDescription";
import type { ReactNode } from "react";

function Providers({ children }: { children: ReactNode }) {
  return (
    <MantineProvider theme={{ respectReducedMotion: true }}>
      <I18nProvider i18n={i18n}>{children}</I18nProvider>
    </MantineProvider>
  );
}

it("saves a description on Enter", () => {
  const save = vi.fn();
  render(<PictureDescription value="" onSave={save} />, { wrapper: Providers });
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "A chart" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(save).toHaveBeenCalledWith("A chart");
});
it("does not save a cancelled description on blur", () => {
  const save = vi.fn();
  render(<PictureDescription value="" onSave={save} />, { wrapper: Providers });
  const field = screen.getByRole("textbox");
  field.focus();
  fireEvent.change(field, { target: { value: "A chart" } });
  fireEvent.keyDown(field, { key: "Escape" });
  expect(save).not.toHaveBeenCalled();
});

it("saves once and focuses the next undescribed picture in the same row", () => {
  const save = vi.fn();
  render(
    <>
      <div data-page-row>
        <PictureDescription value="" onSave={save} />
        <PictureDescription value="already described" onSave={vi.fn()} />
        <PictureDescription value="" onSave={vi.fn()} />
      </div>
      <div data-page-row>
        <PictureDescription value="" onSave={vi.fn()} />
      </div>
    </>,
    { wrapper: Providers },
  );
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
  const view = (value: string) => {
    return <PictureDescription value={value} onSave={save} />;
  };
  const { rerender } = render(view(""), { wrapper: Providers });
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

it("keeps the closing description in place while removing it from the focus order", () => {
  const save = vi.fn();
  const view = (value: string) => {
    return (
      <div data-page-row>
        <PictureDescription value="" onSave={save} />
        <PictureDescription value={value} onSave={save} />
        <PictureDescription value="" onSave={save} />
      </div>
    );
  };
  const { rerender } = render(view(""), { wrapper: Providers });
  const [first, closing, last] = screen.getAllByRole("textbox");

  rerender(view("A chart"));

  expect(closing?.isConnected).toBe(true);
  expect(closing?.closest("[inert]")).not.toBeNull();
  expect(screen.getAllByRole("textbox")).toEqual([first, last]);
  first!.focus();
  fireEvent.keyDown(first!, { key: "Enter" });
  expect(document.activeElement).toBe(last);
});

it("removes the description immediately when reduced motion is requested", () => {
  const matchMedia = window.matchMedia.bind(window);
  const media = vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    return matchMedia(
      query === "(prefers-reduced-motion: reduce)" ? "all" : query,
    );
  });
  try {
    const save = vi.fn();
    const { rerender } = render(<PictureDescription value="" onSave={save} />, {
      wrapper: Providers,
    });
    const field = screen.getByRole("textbox");

    rerender(<PictureDescription value="A chart" onSave={save} />);

    expect(field.isConnected).toBe(false);
  } finally {
    media.mockRestore();
  }
});
