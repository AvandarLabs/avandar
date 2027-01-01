/** Checks the width marker on each header picture state. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { HeaderPictureSlot } from "./HeaderPictureSlot";
import type { useHeaderPicture } from "../useHeaderPicture";

const controls = {
  editable: true,
  value: undefined,
  upload: undefined,
  unavailable: undefined,
  onChoose: vi.fn(),
  onRetry: vi.fn(),
  onRemove: vi.fn(),
} as unknown as ReturnType<typeof useHeaderPicture>;

describe("HeaderPictureSlot", () => {
  it.each([
    { value: undefined, upload: undefined },
    { value: { picture: null, alt: "" }, upload: { status: "working" as const, previewAddress: "blob:preview" } },
    { value: { picture: { url: "https://example.com/cover.png" }, alt: "Cover" }, upload: undefined },
  ])("marks a cover wide throughout editing", (state) => {
    const view = render(<I18nProvider i18n={i18n}><MantineProvider env="test"><QueryClientProvider client={new QueryClient()}><HeaderPictureSlot part="cover" controls={{ ...controls, ...state }} /></QueryClientProvider></MantineProvider></I18nProvider>);
    expect(view.container.querySelector("[data-page-wide]")).toBeTruthy();
    view.unmount();
  });
  it("does not mark a logo wide", () => {
    const view = render(<I18nProvider i18n={i18n}><MantineProvider env="test"><QueryClientProvider client={new QueryClient()}><HeaderPictureSlot part="logo" controls={controls} /></QueryClientProvider></MantineProvider></I18nProvider>);
    expect(view.container.querySelector("[data-page-wide]")).toBeNull();
  });
});
