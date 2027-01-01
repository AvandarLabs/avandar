/** Loading never exposes a draft across accounts or keeps a stale editor. */
import {
  QueryClient,
  QueryClientProvider,
  dehydrate,
} from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import {
  ACCOUNT_ID,
  DATA_PAGE_ID,
  PAGE,
  setUpWorkspaceStore,
} from "../createWorkspaceDataPageStore/__tests__/createWorkspaceDataPageStore.fixtures";
import { useLoadedDataPage } from "./useLoadedDataPage";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageStore } from "../DataPageStore.types";
import type { ReactNode } from "react";

const session = vi.hoisted(() => {
  return { id: "account-a" as string | undefined };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return session.id ? { id: session.id } : undefined;
    },
  };
});
afterEach(() => {
  cleanup();
  session.id = "account-a";
  vi.restoreAllMocks();
});

function _setUp({
  store,
  dataPageId,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
}: {
  store: DataPageStore;
  dataPageId: DataPage.Id | undefined;
  client?: QueryClient;
}) {
  return {
    client,
    ...renderHook(
      () => {
        return useLoadedDataPage({ store, dataPageId });
      },
      {
        wrapper: ({ children }: { children: ReactNode }) => {
          return (
            <QueryClientProvider client={client}>
              {children}
            </QueryClientProvider>
          );
        },
      },
    ),
  };
}

it("shows loading, the loaded document, and a fresh revision on request", async () => {
  const pending =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["load"]>>>();
  const document = DataPageDocument.makeEmpty();
  const store = {
    load: vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue({
      status: "ready",
      document,
      revision: 2,
      pageType: "article",
    }),
    save: vi.fn(),
  };
  const { result, client } = _setUp({
    store,
    dataPageId: "page" as DataPage.Id,
  });
  expect(result.current.loading.status).toBe("loading");
  pending.resolve({
    status: "ready",
    document,
    revision: 1,
    pageType: "blank",
  });
  await waitFor(() => {
    return expect(result.current.loading).toMatchObject({
      status: "loaded",
      result: { revision: 1 },
    });
  });
  expect(
    client
      .getQueryCache()
      .findAll({ queryKey: dataPageDraftKeys.draft("page" as DataPage.Id) }),
  ).toHaveLength(1);
  expect(
    dehydrate(client, {
      shouldDehydrateQuery: (query) => {
        return query.meta?.persist !== false;
      },
    }).queries,
  ).toHaveLength(0);
  act(() => {
    return result.current.onLoadAgain();
  });
  expect(result.current.attempt).toBe(1);
  await waitFor(() => {
    return expect(result.current.loading).toMatchObject({
      status: "loaded",
      result: { revision: 2 },
    });
  });
});

it("offers another load after a rejected read", async () => {
  const store = {
    load: vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({
        status: "ready",
        document: DataPageDocument.makeEmpty(),
        revision: 3,
        pageType: "blank",
      }),
    save: vi.fn(),
  };
  const { result } = _setUp({ store, dataPageId: "page" as DataPage.Id });
  await waitFor(() => {
    return expect(result.current.loading.status).toBe("failed");
  });
  act(() => {
    return result.current.onLoadAgain();
  });
  await waitFor(() => {
    return expect(result.current.loading).toMatchObject({
      status: "loaded",
      result: { revision: 3 },
    });
  });
});

it("checks the confirmed revision on an immediate remount", async () => {
  session.id = ACCOUNT_ID;
  const { store, queryClient } = setUpWorkspaceStore();
  const first = _setUp({
    store,
    dataPageId: DATA_PAGE_ID,
    client: queryClient,
  });
  await waitFor(() => {
    expect(first.result.current.loading).toMatchObject({
      status: "loaded",
      result: { revision: 4 },
    });
  });
  await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
    status: "saved",
    revision: 5,
  });

  first.unmount();
  const reopened = _setUp({
    store,
    dataPageId: DATA_PAGE_ID,
    client: queryClient,
  });
  expect(reopened.result.current.loading.status).toBe("loading");
  await waitFor(() => {
    expect(reopened.result.current.loading.status).toBe("unavailable-offline");
  });
});

it("stops the originating store when the account changes, including retry", async () => {
  const store = {
    load: vi.fn().mockResolvedValue({
      status: "ready",
      document: DataPageDocument.makeEmpty(),
      revision: 1,
      pageType: "blank",
    }),
    save: vi.fn(),
  };
  const { result, rerender } = _setUp({
    store,
    dataPageId: "page" as DataPage.Id,
  });
  await waitFor(() => {
    return expect(result.current.loading.status).toBe("loaded");
  });
  session.id = "account-b";
  rerender();
  expect(result.current.loading.status).toBe("loading");
  act(() => {
    return result.current.onLoadAgain();
  });
  expect(store.load).toHaveBeenCalledTimes(1);
});

it("cancels a pending read before another account mounts with the same cache", async () => {
  const pending =
    Promise.withResolvers<Awaited<ReturnType<DataPageStore["load"]>>>();
  const first = _setUp({
    store: {
      load: () => {
        return pending.promise;
      },
      save: vi.fn(),
    },
    dataPageId: "page" as DataPage.Id,
  });
  session.id = "account-b";
  first.rerender();
  pending.resolve({
    status: "ready",
    document: DataPageDocument.makeEmpty(),
    revision: 9,
    pageType: "blank",
  });
  await act(async () => {
    await pending.promise;
  });
  expect(first.result.current.loading.status).toBe("loading");
  first.unmount();
  const nextAccount = _setUp({
    store: {
      load: () => {
        return new Promise(() => {});
      },
      save: vi.fn(),
    },
    dataPageId: "page" as DataPage.Id,
    client: first.client,
  });
  expect(nextAccount.result.current.loading.status).toBe("loading");
});

it("does not read a real page before authentication, but keeps browser storage independent", async () => {
  session.id = undefined;
  const store = {
    load: vi.fn().mockResolvedValue({
      status: "ready",
      document: DataPageDocument.makeEmpty(),
      revision: 1,
      pageType: "blank",
    }),
    save: vi.fn(),
  };
  _setUp({ store, dataPageId: "page" as DataPage.Id });
  expect(store.load).not.toHaveBeenCalled();
  const browser = _setUp({ store, dataPageId: undefined });
  await waitFor(() => {
    return expect(browser.result.current.loading.status).toBe("loaded");
  });
});
