/** Quiet saving becomes visible only when it lasts, and failures can be retried. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { SaveStatus } from "./SaveStatus";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";

const platform = vi.hoisted(() => ({ value: "web" }));
vi.mock("@/hooks/usePlatformInfo/usePlatformInfo", () => ({ usePlatformInfo: () => platform.value }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); platform.value = "web"; });

function _render(saving: DataPageSaving, isDevelopment = false) {
  const session = { isReadOnly: false, saving, page: isDevelopment ? undefined : {} } as DataPageEditorSession;
  return <I18nProvider i18n={i18n}><MantineProvider><DataPageEditorSessionContext.Provider value={session}><SaveStatus /></DataPageEditorSessionContext.Provider></MantineProvider></I18nProvider>;
}
function _saving(status: DataPageSaving["status"]): DataPageSaving {
  return { status, revision: 1, getSnapshot: () => ({ status, revision: 1 }), saveNow: vi.fn().mockResolvedValue({ status: "saved", revision: 2 }), holdSaves: () => () => {} };
}

it("waits 400ms to say Saving and never calls healthy typing unsaved", async () => {
  vi.useFakeTimers();
  const view = render(_render(_saving("saved")));
  expect(view.getByText("Saved")).toBeTruthy();
  view.rerender(_render(_saving("saving")));
  await act(async () => { await vi.advanceTimersByTimeAsync(399); });
  expect(view.queryByText("Saving")).toBeNull();
  expect(view.queryByText("Not saved yet")).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(view.getByText("Saving")).toBeTruthy();
  expect(view.getByRole("status").textContent).toBe("");
});

it("announces only failure and the first saved result after it", () => {
  const saving = _saving("unsaved");
  const view = render(_render(saving));
  expect(view.getByRole("status").textContent).toBe("Not saved yet");
  fireEvent.click(view.getByRole("button", { name: "Try again" }));
  expect(saving.saveNow).toHaveBeenCalledTimes(1);
  view.rerender(_render(_saving("saved")));
  expect(view.getByRole("status").textContent).toBe("Saved");
  view.rerender(_render(_saving("saving")));
  expect(view.getByRole("status").textContent).toBe("");
});

it("names browser storage for the development page", () => {
  expect(render(_render(_saving("saved"), true)).getByText("Saved in this browser")).toBeTruthy();
});

it("names desktop storage", () => {
  platform.value = "desktop";
  expect(render(_render(_saving("saved"))).getByText("Saved on this computer")).toBeTruthy();
});

it("keeps the conflict out of the status because the band owns it", () => {
  const view = render(_render(_saving("stale")));
  expect(view.queryByText(/Not saved/)).toBeNull();
});

it("offers a retry while there is no connection even before a save has failed", () => {
  const view = render(_render(_saving("saving")));
  act(() => window.dispatchEvent(new Event("offline")));
  expect(view.getByText("Not saved yet", { selector: "p" })).toBeTruthy();
  expect(view.getByRole("button", { name: "Try again" })).toBeTruthy();
});

it("keeps a failed save visibly unsaved throughout its retry until storage is confirmed", async () => {
  vi.useFakeTimers();
  const view = render(_render(_saving("unsaved")));
  view.rerender(_render(_saving("saving")));
  expect(view.getByText("Not saved yet", { selector: "p" })).toBeTruthy();
  expect(view.queryByText("Saved", { selector: "p" })).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(399); });
  expect(view.getByText("Not saved yet", { selector: "p" })).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(601); });
  expect(view.getByText("Not saved yet", { selector: "p" })).toBeTruthy();
  view.rerender(_render(_saving("saved")));
  expect(view.getByText("Saved", { selector: "p" })).toBeTruthy();
});

it("announces one failure episode across repeated retries and one confirmed recovery", () => {
  const view = render(_render(_saving("saved")));
  const live = view.getByRole("status");
  const announcements: string[] = [];
  const observer = new MutationObserver(() => {});
  observer.observe(live, { childList: true, characterData: true, subtree: true });
  const show = (status: DataPageSaving["status"]) => {
    act(() => { view.rerender(_render(_saving(status))); });
    if (observer.takeRecords().length > 0) {
      announcements.push(live.textContent ?? "");
    }
  };
  try {
    show("unsaved");
    show("saving");
    show("unsaved");
    show("saving");
    show("unsaved");
    show("saved");
    expect(announcements.filter(Boolean)).toEqual(["Not saved yet", "Saved"]);
  } finally {
    observer.disconnect();
  }
});

it.each(["online", "offline"] as const)("describes the %s failure reason when the retry action receives keyboard focus", async (connection) => {
  const view = render(_render(_saving("unsaved")));
  if (connection === "offline") {
    act(() => window.dispatchEvent(new Event("offline")));
  }
  const reason = connection === "offline" ? "No connection" : "Avandar did not answer";
  const retry = view.getByRole("button", { name: "Try again" });
  act(() => retry.focus());
  expect(document.activeElement).toBe(retry);
  expect(view.getByRole("button", { name: "Try again", description: reason })).toBe(retry);
  expect(await view.findByRole("tooltip", { name: reason })).toBeTruthy();
});
