/** An author can keep every stopped version while loading and editing again. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserHistory, createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { i18n } from "@/i18n/i18n";
import { CopyNeedsWebError } from "@/clients/dataPages/drafts/DataPageDraftClient/CopyNeedsWebError";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { createTestClient, USER_ID } from "@/clients/dataPages/drafts/DataPageDraftClient/__tests__/DataPageDraftClientTestFixtures";
import { DataPageView } from "@/views/DataPageView/DataPageView";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageStore, SaveDataPageResult } from "@/views/DataPageView/storage/DataPageStore.types";
import type { User } from "$/models/User/User";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { ReactNode } from "react";

const state = vi.hoisted(() => ({ session: undefined as DataPageEditorSession | undefined, accountId: "account-a" }));
vi.mock("@/hooks/users/useCurrentUser", () => ({ useCurrentUser: () => ({ id: state.accountId }) }));
vi.mock("@/clients/AuthClient/AuthClient", () => ({ AuthClient: { getCurrentSession: async () => ({ user: { id: state.accountId } }) } }));
vi.mock("@/components/layouts/AppSlate/AppSlate", () => ({ AppSlate: ({ children, toolbarButtonSection }: { children: ReactNode; toolbarButtonSection: ReactNode }) => <div>{toolbarButtonSection}<div data-testid="scroll-area">{children}</div></div> }));
vi.mock("@/views/DataPageView/page/PageSheet/PageSheet", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/views/DataPageView/page/PageSheet/PageSheet")>();
  const { useDataPageEditorSession } = await import("@/views/DataPageView/page/DataPageEditorSession");
  return { PageSheet: () => { state.session = useDataPageEditorSession(); return <original.PageSheet />; } };
});
const PAGE = { dataPageId: "page", workspaceId: "workspace", name: "Meals" } as DataPageIdentity;

beforeEach(() => {
  state.accountId = "account-a";
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockRejectedValue(new Error("Unexpected copy request"));
});
afterEach(() => { cleanup(); state.session = undefined; vi.restoreAllMocks(); vi.useRealTimers(); });

async function _open(options: { dev?: boolean; save?: DataPageStore["save"]; browser?: boolean } = {}) {
  const document = DataPageDocument.makeEmpty();
  document.header.title = "Meals";
  const store = {
    load: vi.fn<DataPageStore["load"]>(async () => ({ status: "ready" as const, document, revision: 1 })),
    save: options.save ?? vi.fn(async () => ({ status: "stale" as const })),
  };
  const onOpenCopy = vi.fn();
  const onCopiesSaved = vi.fn();
  const root = createRootRoute();
  const editor = createRoute({ getParentRoute: () => root, path: "/", component: () => <DataPageView store={store} page={options.dev ? undefined : PAGE} onOpenCopy={onOpenCopy} onCopiesSaved={onCopiesSaved} /> });
  const destination = createRoute({ getParentRoute: () => root, path: "/next", component: () => <p>Destination</p> });
  const history = options.browser ? createBrowserHistory() : createMemoryHistory({ initialEntries: ["/"] });
  const router = createRouter({ routeTree: root.addChildren([editor, destination]), history });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<I18nProvider i18n={i18n}><MantineProvider env="test"><QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider></MantineProvider></I18nProvider>);
  await waitFor(() => expect(state.session?.editor).toBeTruthy());
  return { store, router, onOpenCopy, onCopiesSaved };
}
async function _conflict(text = "My sentence") {
  act(() => { state.session!.editor.commands.insertContent(text); });
  await act(async () => { await state.session!.saving.saveNow(); });
  await screen.findByText("Someone else changed this page");
}

it("focuses the conflict band, freezes every editor control, and clears its sticky offset on reload", async () => {
  await _open();
  await _conflict();
  const band = screen.getByRole("alert");
  expect(band).toBe(document.activeElement);
  expect(state.session!.isReadOnly).toBe(true);
  expect(state.session!.editor.isEditable).toBe(false);
  expect(screen.getByRole("textbox", { name: "Page title" }).hasAttribute("readonly")).toBe(true);
  expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByTestId("scroll-area").style.getPropertyValue("--data-page-sticky-offset")).not.toBe("");
  expect(within(band).getByRole("button", { name: "Keep mine as a copy" })).toBeTruthy();
  fireEvent.click(within(band).getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  expect(screen.getByTestId("scroll-area").style.getPropertyValue("--data-page-sticky-offset")).toBe("");
  expect(state.session!.editor.can().undo()).toBe(false);
  expect(state.session!.isReadOnly).toBe(false);
});

it("keeps the displayed and held document intact when the focused conflict title gets history shortcuts", async () => {
  const { onOpenCopy } = await _open();
  const { editor } = state.session!;
  const title = screen.getByRole("textbox", { name: "Page title" });
  act(() => { editor.commands.insertContent("My sentence"); });
  fireEvent.change(title, { target: { value: "Another title" } });
  act(() => { editor.commands.undo(); });
  expect(editor.can().undo()).toBe(true);
  expect(editor.can().redo()).toBe(true);
  await act(async () => { await state.session!.saving.saveNow(); });
  await screen.findByText("Someone else changed this page");
  act(() => { title.focus(); });
  expect(document.activeElement).toBe(title);
  const expected = editor.getJSON();
  const held = structuredClone(state.session!.heldVersions.versions[0]!.document);
  expect(held.header.title).toBe("Meals");
  expect(JSON.stringify(held)).toContain("My sentence");
  fireEvent.keyDown(title, { ctrlKey: true, key: "z" });
  expect(editor.getJSON()).toEqual(expected);
  fireEvent.keyDown(title, { metaKey: true, shiftKey: true, key: "Z" });
  expect(editor.getJSON()).toEqual(expected);
  expect(state.session!.heldVersions.versions[0]!.document).toEqual(held);
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce("copy" as DataPageIdentity["dataPageId"]);
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await waitFor(() => expect(onOpenCopy).toHaveBeenCalledWith("copy"));
  expect(vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[0]?.[0].document).toEqual({
    ...held,
    header: { ...held.header, title: "Meals (copy)" },
  });
});

it("keeps two conflict snapshots independently and copies the cleaned author document", async () => {
  const { onOpenCopy } = await _open();
  act(() => { state.session!.editor.commands.insertContent("First sentence"); AddLine.open(state.session!.editor.view, 0); });
  await act(async () => { await state.session!.saving.saveNow(); });
  fireEvent.click(await screen.findByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await _conflict("Second sentence");
  expect(screen.getAllByRole("button", { name: "Keep mine as a copy" })).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await waitFor(() => expect(screen.getAllByText(/Your version from/)).toHaveLength(2));
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce("copy" as DataPageIdentity["dataPageId"]);
  fireEvent.click(screen.getAllByRole("button", { name: "Keep mine as a copy" })[1]!);
  await waitFor(() => expect(onOpenCopy).toHaveBeenCalledWith("copy"));
  const copy = vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[0]![0];
  expect(copy.name).toBe("Meals (copy)");
  expect(copy.document?.header.title).toBe("Meals (copy)");
  expect(JSON.stringify(copy.document)).toContain("First sentence");
  expect(JSON.stringify(copy.document)).not.toContain('"/"');
  expect(screen.getAllByRole("button", { name: "Keep mine as a copy" })).toHaveLength(1);
});

it("keeps a failed copy in the band with a recoverable reason", async () => {
  await _open();
  await _conflict();
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce({ code: "42501" });
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await screen.findByText(/Ask your workspace admin for access/);
  expect(screen.getByRole("button", { name: "Show their version" })).toBeTruthy();
  expect(state.session!.heldVersions.versions).toHaveLength(1);
});

it("keeps a desktop-only version here without directing the author to another browser", async () => {
  await _open();
  await _conflict();
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce(new CopyNeedsWebError());
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  const error = await screen.findByText(/Your changes are still here/);
  expect(error.textContent).not.toMatch(/browser|again/i);
  expect(error.textContent).toMatch(/desktop app/i);
  expect(error.textContent).toMatch(/keep this page open/i);
  expect(state.session!.heldVersions.versions).toHaveLength(1);
});

it("offers only supported desktop conflict choices and protects the version until explicit deletion", async () => {
  document.documentElement.dataset.avaPlatform = "desktop";
  try {
    const { router } = await _open({ browser: true });
    await _conflict("Local text");
    const band = screen.getByRole("alert");
    expect(within(band).queryByRole("button", { name: "Keep mine as a copy" })).toBeNull();
    expect(band.textContent).toContain("Your last changes are not saved.");
    expect(band.textContent).toMatch(/copy any text you need/i);
    act(() => { void router.navigate({ to: "/next" }); });
    const leave = await screen.findByRole("dialog");
    expect(within(leave).queryByRole("button", { name: "Keep mine as a copy" })).toBeNull();
    expect(within(leave).getByRole("button", { name: "Delete my version" })).toBeTruthy();
    fireEvent.click(within(leave).getByRole("button", { name: "Stay" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("Destination")).toBeNull();
    expect(state.session!.editor.getText()).toContain("Local text");
    fireEvent.click(within(band).getByRole("button", { name: "Show their version" }));
    const close = await screen.findByRole("button", { name: "Close my version" });
    expect(screen.queryByRole("button", { name: "Keep mine as a copy" })).toBeNull();
    expect(JSON.stringify(state.session!.heldVersions.versions[0]?.document)).toContain("Local text");
    const heldEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(heldEvent);
    expect(heldEvent.defaultPrevented).toBe(true);
    fireEvent.click(close);
    const row = await screen.findByRole("dialog");
    expect(within(row).queryByRole("button", { name: "Keep mine as a copy" })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(within(row).getByRole("button", { name: "Stay" })));
    fireEvent.click(within(row).getByRole("button", { name: "Delete my version" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Close my version" })).toBeNull());
    expect(state.session!.heldVersions.versions).toHaveLength(0);
    expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
  } finally {
    delete document.documentElement.dataset.avaPlatform;
  }
});

it("asks before closing a held line and Escape keeps it", async () => {
  await _open();
  await _conflict();
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  const close = await screen.findByRole("button", { name: "Close my version" });
  close.focus();
  fireEvent.click(close);
  const dialog = await screen.findByRole("dialog");
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "Keep mine as a copy" })).toBe(document.activeElement));
  fireEvent.keyDown(document.activeElement!, { key: "Escape", code: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(close));
  fireEvent.click(screen.getByRole("button", { name: "Close my version" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete my version" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Close my version" })).toBeNull());
});

it("copies every held version before completing navigation", async () => {
  const { router, onCopiesSaved } = await _open();
  await _conflict("First");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await _conflict("Second");
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValue("copy" as DataPageIdentity["dataPageId"]);
  act(() => { void router.navigate({ to: "/next" }); });
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Keep your 2 versions?")).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep them as copies" }));
  await screen.findByText("Destination");
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(2);
  expect(onCopiesSaved).toHaveBeenCalledWith([
    { dataPageId: "copy", name: "Meals (copy)" },
    { dataPageId: "copy", name: "Meals (copy)" },
  ]);
});

it("retries only the failed copy before reaching the original destination", async () => {
  const { router, onCopiesSaved } = await _open();
  await _conflict("First");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await _conflict("Second");
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce("copy" as DataPageIdentity["dataPageId"]).mockRejectedValueOnce(new Error("offline"));
  act(() => { void router.navigate({ to: "/next" }); });
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep them as copies" }));
  await screen.findByText(/We couldn't make a copy/);
  expect(screen.queryByText("Destination")).toBeNull();
  expect(state.session!.heldVersions.versions).toHaveLength(1);
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(2);
  const copiedDocuments = vi.mocked(DataPageDraftClient.createPageCopy).mock.calls.map(([request]) => request.document);
  expect(JSON.stringify(copiedDocuments[0])).toContain("First");
  expect(JSON.stringify(copiedDocuments[1])).toContain("Second");
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce("retry-copy" as DataPageIdentity["dataPageId"]);
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Keep mine as a copy" }));
  await screen.findByText("Destination");
  expect(router.state.location.pathname).toBe("/next");
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(3);
  expect(vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[2]?.[0].document).toEqual(copiedDocuments[1]);
  expect(onCopiesSaved.mock.calls.flatMap(([copies]) => copies)).toEqual([
    { dataPageId: "copy", name: "Meals (copy)" },
    { dataPageId: "retry-copy", name: "Meals (copy)" },
  ]);
});

it("has no copy action at the development address and protects held versions on tab close", async () => {
  const { router } = await _open({ dev: true, browser: true });
  await _conflict();
  expect(screen.queryByRole("button", { name: "Keep mine as a copy" })).toBeNull();
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  act(() => { void router.navigate({ to: "/next" }); });
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).queryByRole("button", { name: "Keep mine as a copy" })).toBeNull();
  expect(within(dialog).getByRole("button", { name: "Delete my version" })).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  expect(screen.queryByRole("button", { name: "Keep mine as a copy" })).toBeNull();
  const heldEvent = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(heldEvent);
  expect(heldEvent.defaultPrevented).toBe(true);
});

it("saves ordinary edits before leaving without a question", async () => {
  const save = vi.fn(async () => ({ status: "saved" as const, revision: 2 }));
  const { router } = await _open({ save });
  act(() => { state.session!.editor.commands.insertContent("My edit"); void router.navigate({ to: "/next" }); });
  await screen.findByText("Destination");
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("lets the author stay after a failed ordinary save or explicitly leave anyway", async () => {
  const { router } = await _open({ save: async () => ({ status: "failed" }) });
  act(() => { state.session!.editor.commands.insertContent("My edit"); void router.navigate({ to: "/next" }); });
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Stay" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByText("Destination")).toBeNull();
  act(() => { void router.navigate({ to: "/next" }); });
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Leave anyway" }));
  await screen.findByText("Destination");
});

it("waits two seconds for an ordinary save before asking to leave", async () => {
  const pending = Promise.withResolvers<SaveDataPageResult>();
  const { router } = await _open({ save: () => pending.promise });
  vi.useFakeTimers();
  act(() => { state.session!.editor.commands.insertContent("My edit"); void router.navigate({ to: "/next" }); });
  await act(async () => { await vi.advanceTimersByTimeAsync(1999); });
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Stay" }));
  pending.resolve({ status: "saved", revision: 2 });
  await act(async () => { await vi.advanceTimersByTimeAsync(10); });
  expect(screen.queryByText("Destination")).toBeNull();
});

it("waits for an edit made during the leave save before completing navigation", async () => {
  const first = Promise.withResolvers<SaveDataPageResult>();
  const second = Promise.withResolvers<SaveDataPageResult>();
  const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "failed" }).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { router } = await _open({ save });
  vi.useFakeTimers();
  act(() => { state.session!.editor.commands.insertContent("First edit"); void router.navigate({ to: "/next" }); });
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(save).toHaveBeenCalledTimes(1);
  act(() => { state.session!.editor.commands.insertContent("Newer edit"); });
  await act(async () => { first.resolve({ status: "saved", revision: 2 }); await vi.advanceTimersByTimeAsync(0); });

  expect(screen.queryByText("Destination")).toBeNull();
  expect(state.session!.editor.isDestroyed).toBe(false);
  expect(save).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(save.mock.calls[1]?.[0])).toContain("Newer edit");
  expect(save.mock.calls[1]?.[1]).toBe(2);
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => { second.resolve({ status: "saved", revision: 3 }); await vi.advanceTimersByTimeAsync(0); });
  expect(screen.getByText("Destination")).toBeTruthy();
});

it("uses one two-second deadline for all edits made during a leave save", async () => {
  const first = Promise.withResolvers<SaveDataPageResult>();
  const second = Promise.withResolvers<SaveDataPageResult>();
  const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "failed" }).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { router } = await _open({ save });
  vi.useFakeTimers();
  act(() => { state.session!.editor.commands.insertContent("First edit"); void router.navigate({ to: "/next" }); });
  await act(async () => { await vi.advanceTimersByTimeAsync(1499); });
  act(() => { state.session!.editor.commands.insertContent("Newer edit"); });
  await act(async () => { await vi.advanceTimersByTimeAsync(1); first.resolve({ status: "saved", revision: 2 }); });
  await act(async () => { await vi.advanceTimersByTimeAsync(499); });
  expect(screen.queryByText("Destination")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  const dialog = screen.getByRole("dialog", { name: "Your last changes are not saved" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await act(async () => { second.resolve({ status: "failed" }); await vi.advanceTimersByTimeAsync(0); });
  expect(screen.queryByText("Destination")).toBeNull();
  expect(state.session!.editor.getText()).toContain("Newer edit");
});

it("holds the newest edit when the second leave save finds a conflict", async () => {
  const first = Promise.withResolvers<SaveDataPageResult>();
  const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "failed" }).mockReturnValueOnce(first.promise).mockResolvedValueOnce({ status: "stale" });
  const { router } = await _open({ save });
  vi.useFakeTimers();
  act(() => { state.session!.editor.commands.insertContent("First edit"); void router.navigate({ to: "/next" }); });
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  act(() => { state.session!.editor.commands.insertContent("Newer edit"); });
  await act(async () => { first.resolve({ status: "saved", revision: 2 }); await vi.advanceTimersByTimeAsync(0); });

  expect(screen.queryByText("Destination")).toBeNull();
  const dialog = screen.getByRole("dialog", { name: "Keep your version?" });
  expect(JSON.stringify(state.session!.heldVersions.versions[0]?.document)).toContain("Newer edit");
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(state.session!.editor.getText()).toContain("Newer edit");
  expect(state.session!.heldVersions.versions).toHaveLength(1);
});

it("defers a delayed conflict's focus until the leave dialog releases it once", async () => {
  const pending = Promise.withResolvers<SaveDataPageResult>();
  const { router } = await _open({ save: () => pending.promise });
  vi.useFakeTimers();
  act(() => { state.session!.editor.commands.insertContent("My late conflict"); void router.navigate({ to: "/next" }); });
  await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
  const dialog = screen.getByRole("dialog", { name: "Your last changes are not saved" });
  const stay = within(dialog).getByRole("button", { name: "Stay" });
  act(() => { stay.focus(); });
  expect(document.activeElement).toBe(stay);
  const focusedAlerts: Element[] = [];
  const rememberFocus = (event: FocusEvent) => {
    if (event.target instanceof Element && event.target.getAttribute("role") === "alert") {
      focusedAlerts.push(event.target);
    }
  };
  document.addEventListener("focusin", rememberFocus, true);
  try {
    await act(async () => { pending.resolve({ status: "stale" }); await vi.advanceTimersByTimeAsync(0); });
    const band = screen.getByRole("alert");
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(focusedAlerts).toHaveLength(0);
    expect(document.activeElement).toBe(stay);
    expect(JSON.stringify(state.session!.heldVersions.versions[0]?.document)).toContain("My late conflict");
    expect(screen.queryByText("Destination")).toBeNull();

    fireEvent.click(stay);
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(band);
    expect(focusedAlerts).toEqual([band]);
    const showTheirs = within(band).getByRole("button", { name: "Show their version" });
    act(() => { showTheirs.focus(); void router.navigate({ to: "/next" }); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Stay" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(document.activeElement).toBe(showTheirs);
    expect(focusedAlerts).toEqual([band]);
    expect(state.session!.heldVersions.versions).toHaveLength(1);
    expect(screen.queryByText("Destination")).toBeNull();
  } finally {
    document.removeEventListener("focusin", rememberFocus, true);
  }
});


it("keeps the leave guard active while the newer page is still loading", async () => {
  const { store, router } = await _open();
  await _conflict();
  const pending = Promise.withResolvers<Awaited<ReturnType<DataPageStore["load"]>>>();
  store.load.mockReturnValueOnce(pending.promise);
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  act(() => { void router.navigate({ to: "/next" }); });
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Keep your version?")).toBeTruthy();
  expect(screen.queryByText("Destination")).toBeNull();
});


it("names another tab or device when this account saved the conflicting revision", async () => {
  await _open({ save: async () => ({ status: "stale", updatedBy: "account-a" as User.Id }) });
  act(() => { state.session!.editor.commands.insertContent("My edit"); });
  await act(async () => { await state.session!.saving.saveNow(); });
  expect(await screen.findByText("This page was changed in another tab or on another device.")).toBeTruthy();
  expect(screen.queryByText("Someone else changed this page")).toBeNull();
});

it("keeps the generic conflict wording for a different author", async () => {
  await _open({ save: async () => ({ status: "stale", updatedBy: "account-b" as User.Id }) });
  await _conflict();
  expect(screen.queryByText("This page was changed in another tab or on another device.")).toBeNull();
});

it("continues to protect a held version after a failed reload", async () => {
  const { store, router } = await _open();
  await _conflict();
  store.load.mockRejectedValueOnce(new Error("offline"));
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByRole("button", { name: "Try again" });
  act(() => { void router.navigate({ to: "/next" }); });
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(screen.queryByText("Destination")).toBeNull();
});


it("Escape stays while a copy is still being stored", async () => {
  const { router } = await _open();
  await _conflict();
  const pending = Promise.withResolvers<DataPageIdentity["dataPageId"]>();
  vi.mocked(DataPageDraftClient.createPageCopy).mockReturnValueOnce(pending.promise);
  act(() => { void router.navigate({ to: "/next" }); });
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep mine as a copy" }));
  fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  pending.resolve("copy" as DataPageIdentity["dataPageId"]);
  await act(async () => { await pending.promise; });
  expect(screen.queryByText("Destination")).toBeNull();
});


it.each(["success", "failure"] as const)(
  "shares one copy RPC between the dismissed leave dialog and the conflict band on %s",
  async (outcome) => {
    state.accountId = USER_ID;
    const { client, rpc, completeRequest, response } = createTestClient();
    vi.mocked(DataPageDraftClient.createPageCopy).mockImplementation(client.createPageCopy);
    const pending = Promise.withResolvers<typeof response>();
    completeRequest.mockReturnValueOnce(pending.promise);
    const { router, onOpenCopy } = await _open();
    await _conflict();
    act(() => { void router.navigate({ to: "/next" }); });
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep mine as a copy" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("rpc_data_pages__create_copy", expect.anything()));
    fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(onOpenCopy).not.toHaveBeenCalled();
    expect(state.session!.heldVersions.versions).toHaveLength(1);
    if (outcome === "failure") {
      await act(async () => { pending.reject(new Error("offline")); });
      await screen.findByText(/We couldn't make a copy/);
      expect(state.session!.heldVersions.versions).toHaveLength(1);
      expect(onOpenCopy).not.toHaveBeenCalled();
      response.data = "retry";
      fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
      await waitFor(() => expect(onOpenCopy).toHaveBeenCalledWith("retry"));
      expect(rpc).toHaveBeenCalledTimes(2);
    } else {
      await act(async () => { pending.resolve({ data: "copy", error: null }); });
      expect(onOpenCopy).toHaveBeenCalledWith("copy");
      expect(rpc).toHaveBeenCalledTimes(1);
    }
    expect(onOpenCopy).toHaveBeenCalledTimes(1);
    expect(state.session!.heldVersions.versions).toHaveLength(0);
    expect(screen.queryByText("Destination")).toBeNull();
  },
);

it("disposes the editor and its pending leave question when the originating account changes", async () => {
  const { router } = await _open();
  await _conflict();
  const editor = state.session!.editor;
  act(() => { void router.navigate({ to: "/next" }); });
  await screen.findByRole("dialog");
  state.accountId = "account-b";
  act(() => { state.session!.heldVersions.hold(DataPageDocument.makeEmpty()); });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(screen.queryByText("Destination")).toBeNull();
  await waitFor(() => expect(editor.isDestroyed).toBe(true));
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
});

it("does not open a late copy in another account's editor", async () => {
  const { onOpenCopy } = await _open();
  await _conflict();
  const pending = Promise.withResolvers<DataPageIdentity["dataPageId"]>();
  vi.mocked(DataPageDraftClient.createPageCopy).mockReturnValueOnce(pending.promise);
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await waitFor(() => expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(1));
  state.accountId = "account-b";
  act(() => { state.session!.heldVersions.hold(DataPageDocument.makeEmpty()); });
  pending.resolve("copy" as DataPageIdentity["dataPageId"]);
  await act(async () => { await pending.promise; });
  expect(onOpenCopy).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
});

it("keeps newer dirty edits after a held copy is stored until the author saves or discards them", async () => {
  const save = vi.fn<DataPageStore["save"]>()
    .mockResolvedValueOnce({ status: "stale" })
    .mockResolvedValue({ status: "failed" });
  const { router } = await _open({ save });
  await _conflict("Held version A");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  act(() => { state.session!.editor.commands.insertContent("Newer edit B"); });
  await act(async () => { await state.session!.saving.saveNow(); });
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce("copy-a" as DataPageIdentity["dataPageId"]);

  act(() => { void router.navigate({ to: "/next" }); });
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep mine as a copy" }));
  const unsaved = await screen.findByRole("dialog", { name: "Your last changes are not saved" });
  expect(screen.queryByText("Destination")).toBeNull();
  expect(state.session!.heldVersions.versions).toHaveLength(0);
  expect(JSON.stringify(vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[0]?.[0].document)).toContain("Held version A");
  expect(JSON.stringify(save.mock.calls.at(-1)?.[0])).toContain("Newer edit B");
  fireEvent.click(within(unsaved).getByRole("button", { name: "Stay" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(state.session!.editor.getText()).toContain("Newer edit B");
  expect(screen.queryByText("Destination")).toBeNull();

  act(() => { void router.navigate({ to: "/next" }); });
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Leave anyway" }));
  await screen.findByText("Destination");
});

it("saves newer dirty edits separately after the author deletes an older held version", async () => {
  const save = vi.fn<DataPageStore["save"]>()
    .mockResolvedValueOnce({ status: "stale" })
    .mockResolvedValue({ status: "failed" });
  const { router } = await _open({ save });
  await _conflict("Held version A");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  act(() => { state.session!.editor.commands.insertContent("Newer edit B"); });
  await act(async () => { await state.session!.saving.saveNow(); });

  act(() => { void router.navigate({ to: "/next" }); });
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete my version" }));
  const unsaved = await screen.findByRole("dialog", { name: "Your last changes are not saved" });
  fireEvent.click(within(unsaved).getByRole("button", { name: "Stay" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(state.session!.editor.getText()).toContain("Newer edit B");
  expect(screen.queryByText("Destination")).toBeNull();

  save.mockResolvedValue({ status: "saved", revision: 2 });
  act(() => { void router.navigate({ to: "/next" }); });
  await screen.findByText("Destination");
  expect(JSON.stringify(save.mock.calls.at(-1)?.[0])).toContain("Newer edit B");
});

it("never lets consent to close one held row authorize navigation over another", async () => {
  const { router } = await _open();
  await _conflict("Held version A");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await _conflict("Held version B");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Close my version" })).toHaveLength(2));
  const [versionA, versionB] = state.session!.heldVersions.versions;
  fireEvent.click(screen.getAllByRole("button", { name: "Close my version" })[1]!);
  const rowDialog = await screen.findByRole("dialog", { name: "Keep your version?" });
  act(() => { void router.navigate({ to: "/next" }); });
  fireEvent.click(within(rowDialog).getByRole("button", { name: "Delete my version" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(state.session!.heldVersions.versions.map((version) => version.id)).toEqual([versionB!.id]);
  expect(state.session!.heldVersions.versions.some((version) => version.id === versionA!.id)).toBe(false);
  expect(screen.queryByText("Destination")).toBeNull();

  act(() => { void router.navigate({ to: "/next" }); });
  const leaveDialog = await screen.findByRole("dialog", { name: "Keep your version?" });
  expect(screen.queryByText("Destination")).toBeNull();
  fireEvent.click(within(leaveDialog).getByRole("button", { name: "Delete my version" }));
  await screen.findByText("Destination");
});
