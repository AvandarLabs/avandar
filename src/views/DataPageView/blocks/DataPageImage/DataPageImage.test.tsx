// @vitest-environment happy-dom
import { I18nProvider } from "@lingui/react";
import { i18n } from "@/i18n/i18n";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useLayoutEffect } from "react";
import { DataPageImage } from "./DataPageImage";
import { DataPagePictureSourceContext } from "../../pictures/DataPagePictureSourceContext";

afterEach(() => { cleanup(); onlineManager.setOnline(true); vi.restoreAllMocks(); });

it("shows the description when a file has no source", () => {
  render(<I18nProvider i18n={i18n}><QueryClientProvider client={new QueryClient()}><DataPageImage picture={{ fileId: "one" }} alt="A tree" width={400} height={200} /></QueryClientProvider></I18nProvider>);
  expect(screen.getByRole("img", { name: "A tree" })).toBeTruthy();
});

it("shows the description while a file query is paused offline", async () => {
  onlineManager.setOnline(false);
  const source = { id: "page", load: vi.fn() };
  render(<I18nProvider i18n={i18n}><QueryClientProvider client={new QueryClient()}><DataPagePictureSourceContext.Provider value={source}><DataPageImage picture={{ fileId: "one" }} alt="A tree" /></DataPagePictureSourceContext.Provider></QueryClientProvider></I18nProvider>);
  await waitFor(() => expect(screen.getByRole("img", { name: "A tree" })).toBeTruthy());
});

it("loads one file for two pictures, excludes it from persistence, and revokes both addresses", async () => {
  const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const source = { id: "page", load: vi.fn().mockResolvedValue(new Blob(["picture"])) };
  const client = new QueryClient();
  const view = render(<I18nProvider i18n={i18n}><QueryClientProvider client={client}><DataPagePictureSourceContext.Provider value={source}><DataPageImage picture={{ fileId: "one" }} alt="First" /><DataPageImage picture={{ fileId: "one" }} alt="Second" /></DataPagePictureSourceContext.Provider></QueryClientProvider></I18nProvider>);
  await waitFor(() => expect(screen.getByAltText("First").getAttribute("src")).toBe("blob:picture"));
  expect(source.load).toHaveBeenCalledOnce();
  expect(client.getQueryCache().find({ queryKey: ["data-page-picture", "page", "one"] })?.meta).toEqual({ persist: false });
  view.unmount();
  expect(create).toHaveBeenCalledTimes(2);
  expect(revoke).toHaveBeenCalledTimes(2);
});

it("recovers when a failed web picture is replaced", () => {
  const client = new QueryClient();
  const view = render(<I18nProvider i18n={i18n}><QueryClientProvider client={client}><DataPageImage picture={{ url: "https://example.org/one" }} alt="Tree" /></QueryClientProvider></I18nProvider>);
  fireEvent.error(screen.getByAltText("Tree"));
  expect(screen.getByRole("img", { name: "Tree" }).tagName).toBe("DIV");
  view.rerender(<I18nProvider i18n={i18n}><QueryClientProvider client={client}><DataPageImage picture={{ url: "https://example.org/two" }} alt="Tree" /></QueryClientProvider></I18nProvider>);
  expect(screen.getByAltText("Tree").getAttribute("src")).toBe("https://example.org/two");
});

it("does not render the previous blob address when the file changes", async () => {
  const first = new Blob(["first"]);
  const second = new Blob(["second"]);
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => blob === first ? "blob:first" : "blob:second");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const client = new QueryClient();
  client.setQueryData(["data-page-picture", "page", "one"], first);
  client.setQueryData(["data-page-picture", "page", "two"], second);
  const source = { id: "page", load: vi.fn() };
  const observed: (string | null)[] = [];
  function Observe({ fileId }: { fileId: string }) {
    useLayoutEffect(() => {
      observed.push(document.querySelector('img[alt="Tree"]')?.getAttribute("src") ?? null);
    }, [fileId]);
    return <DataPagePictureSourceContext.Provider value={source}><DataPageImage picture={{ fileId }} alt="Tree" /></DataPagePictureSourceContext.Provider>;
  }
  const view = render(<I18nProvider i18n={i18n}><QueryClientProvider client={client}><Observe fileId="one" /></QueryClientProvider></I18nProvider>);
  await waitFor(() => expect(screen.getByAltText("Tree").getAttribute("src")).toBe("blob:first"));
  observed.length = 0;
  view.rerender(<I18nProvider i18n={i18n}><QueryClientProvider client={client}><Observe fileId="two" /></QueryClientProvider></I18nProvider>);
  await waitFor(() => expect(screen.getByAltText("Tree").getAttribute("src")).toBe("blob:second"));
  expect(observed).not.toContain("blob:first");
});

it("retries an address after another picture has replaced it", () => {
  const client = new QueryClient();
  const picture = (url: string) => <I18nProvider i18n={i18n}><QueryClientProvider client={client}><DataPageImage picture={{ url }} alt="Tree" /></QueryClientProvider></I18nProvider>;
  const view = render(picture("https://example.org/one"));
  fireEvent.error(screen.getByAltText("Tree"));
  view.rerender(picture("https://example.org/two"));
  view.rerender(picture("https://example.org/one"));
  expect(screen.getByAltText("Tree").getAttribute("src")).toBe("https://example.org/one");
});

it("reserves the specified ratio while loading", () => {
  const source = { id: "page", load: vi.fn(() => new Promise<Blob>(() => {})) };
  render(<I18nProvider i18n={i18n}><QueryClientProvider client={new QueryClient()}><DataPagePictureSourceContext.Provider value={source}><DataPageImage picture={{ fileId: "one" }} alt="Tree" width={400} height={200} /></DataPagePictureSourceContext.Provider></QueryClientProvider></I18nProvider>);
  const placeholder = document.querySelector<HTMLElement>("[data-page-picture-placeholder]");
  expect(placeholder?.getAttribute("aria-busy")).toBe("true");
  expect(placeholder?.style.getPropertyValue("--picture-ratio")).toBe("400 / 200");
});

it.each(["", "   "])("uses the fallback for a missing picture with blank description %j", (alt) => {
  render(<I18nProvider i18n={i18n}><QueryClientProvider client={new QueryClient()}><DataPageImage picture={{ fileId: "missing" }} alt={alt} /></QueryClientProvider></I18nProvider>);
  expect(screen.getByRole("img", { name: "Picture without a description" })).toBeTruthy();
});
