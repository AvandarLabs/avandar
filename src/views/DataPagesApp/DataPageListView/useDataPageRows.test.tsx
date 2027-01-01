import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { useDataPageRows } from "./useDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

const mock = vi.hoisted(() => ({ user: { id: "me" } as { id: string } | undefined, drafts: [{ dataPageId: "page", title: "Draft title", updatedAt: "2026-02-01" }] as Array<{ dataPageId: string; title: string; updatedAt: string }> | undefined, error: false, local: vi.fn(async () => new Map()) }));
vi.mock("@/hooks/users/useCurrentUser", () => ({ useCurrentUser: () => mock.user }));
vi.mock("@/clients/dataPages/drafts/dataPageDraftQueries", () => ({ useDataPageDraftSummaries: () => ({ data: mock.drafts, error: mock.error || !mock.drafts ? new Error("failed") : null }) }));
vi.mock("@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient", () => ({ DataPageDraftClient: { getLocalDrafts: mock.local } }));
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => ({ DatasetClient: { useGetAll: () => [[]] } }));
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => ({ LocalDatasetClient: { useGetAll: () => [[]] } }));
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => ({ AvaMapClient: { useGetAll: () => [[]] } }));

it("uses readable draft metadata and does not call a converted page offline ready without its cached draft", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = { id: "page", name: "Old name", ownerId: "me", updatedAt: "2026-01-01", config: { legacy: true } } as DataPage.T;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result, rerender } = renderHook(() => useDataPageRows([page], "workspace" as DataPage.T["workspaceId"]), { wrapper });
  await waitFor(() => expect(mock.local).toHaveBeenCalled());
  expect(result.current.rows[0].title).toBe("Draft title");
  expect(result.current.rows[0].lastEditedAt).toBe("2026-02-01");
  expect(result.current.getOfflineStatus(result.current.rows[0])).toBe("none");
  expect(client.getQueryCache().find({ queryKey: ["local-drafts", "workspace", "me"] })).toBeDefined();
  mock.user = undefined;
  rerender();
  expect(result.current.getOfflineStatus(result.current.rows[0])).toBe("none");
});

it("falls back to the page name and date when draft summaries fail", () => {
  mock.user = { id: "me" };
  mock.drafts = undefined;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = { id: "page", name: "Page name", ownerId: "me", updatedAt: "2026-01-01", config: {} } as DataPage.T;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useDataPageRows([page], "workspace" as DataPage.T["workspaceId"]), { wrapper });
  expect(result.current.rows[0].title).toBe("Page name");
  expect(result.current.rows[0].lastEditedAt).toBe("2026-01-01");
});

it("discards cached draft metadata when its refetch fails", () => {
  mock.user = { id: "me" };
  mock.drafts = [{ dataPageId: "page", title: "Stale draft", updatedAt: "2026-02-01" }];
  mock.error = true;
  const client = new QueryClient();
  const page = { id: "page", name: "Reader title", ownerId: "me", updatedAt: "2026-01-01", config: {} } as DataPage.T;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useDataPageRows([page], "workspace" as DataPage.T["workspaceId"]), { wrapper });
  expect(result.current.rows[0]).toMatchObject({ title: "Reader title", lastEditedAt: "2026-01-01" });
  mock.error = false;
});

it("refreshes the offline badge when another tab changes the account's cached draft", async () => {
  mock.user = { id: "me" };
  mock.drafts = [{ dataPageId: "page", title: "Draft title", updatedAt: "2026-02-01" }];
  mock.local.mockClear().mockResolvedValue(new Map());
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const page = { id: "page", name: "Page name", ownerId: "me", updatedAt: "2026-01-01", config: {} } as DataPage.T;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useDataPageRows([page], "workspace" as DataPage.T["workspaceId"]), { wrapper });
  const badge = () => result.current.getOfflineStatus(result.current.rows[0]);
  await waitFor(() => expect(mock.local).toHaveBeenCalledOnce());
  expect(badge()).toBe("none");
  mock.local.mockResolvedValue(new Map([["page", DataPageDocument.toJson(DataPageDocument.makeEmpty())]]));
  const otherTab = new BroadcastChannel("avandar:data-page-offline-copy");
  try {
    otherTab.postMessage({ accountId: "someone-else", dataPageId: "page" });
    otherTab.postMessage({ accountId: "me", dataPageId: "elsewhere" });
    otherTab.postMessage({ accountId: "me", dataPageId: "page" });
    await waitFor(() => expect(badge()).toBe("full"));
    expect(mock.local).toHaveBeenCalledTimes(2);

    const newScan = Promise.withResolvers<Map<string, unknown>>();
    mock.local.mockReturnValueOnce(newScan.promise);
    otherTab.postMessage({ accountId: "me", dataPageId: "page" });
    await waitFor(() => expect(badge()).toBe("none"));
    await act(async () => {
      newScan.resolve(new Map());
      await newScan.promise;
    });
  } finally {
    otherTab.close();
  }
});
