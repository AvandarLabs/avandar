/**
 * A reload notice explains offline and already-tried outcomes without a loop.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@/test-utils";
import { pageReloads } from "./pageReloads";
import { ReloadNotice } from "./ReloadNotice";
import type { DataPage } from "$/models/DataPage/DataPage";

const reload = vi.hoisted(() => {
  return vi.fn();
});
vi.mock("@/lib/offline/reloadLatestVersion/reloadLatestVersion", () => {
  return {
    reloadLatestVersion: reload,
  };
});
const PAGE = "page-1" as DataPage.Id;
beforeEach(() => {
  sessionStorage.clear();
  reload.mockReset().mockResolvedValue("no_connection");
});
afterEach(cleanup);
it("keeps the page's reload mark empty while disconnected", async () => {
  render(<ReloadNotice dataPageId={PAGE} />);
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(
    await screen.findByText(
      'No connection. Check your internet, then choose "Reload" again.',
    ),
  ).toBeTruthy();
  expect(pageReloads.hasReloaded(PAGE)).toBe(false);
});
it("stops offering another reload when the last one did not help", async () => {
  reload.mockResolvedValue("reloading");
  const view = render(<ReloadNotice dataPageId={PAGE} />);
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  await waitFor(() => {
    return expect(pageReloads.hasReloaded(PAGE)).toBe(true);
  });
  view.unmount();
  render(<ReloadNotice dataPageId={PAGE} />);
  expect(
    screen.getByText(
      "This page can't be opened here yet. Ask your workspace admin.",
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Reload" })).toBeNull();
});
it("uses a reading band and the same reload action for a newer readable page", async () => {
  render(<ReloadNotice dataPageId={PAGE} canRead />);
  expect(
    screen.getByText(
      "This page was made with a newer version of Avandar. You can read it.",
    ),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reload to edit" }));
  await waitFor(() => {
    return expect(reload).toHaveBeenCalledOnce();
  });
});
it("keeps development reloads independent of workspace marks", async () => {
  reload.mockResolvedValue("reloading");
  const view = render(<ReloadNotice />);
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  await waitFor(() => {
    return expect(reload).toHaveBeenCalledOnce();
  });
  view.unmount();
  render(<ReloadNotice />);
  expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
  expect(sessionStorage.length).toBe(0);
});
