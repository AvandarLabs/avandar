import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { LocalDraftCache } from "@/clients/dataPages/drafts/LocalDraftCache";
import { useDataPageRows } from "./useDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { ReactNode } from "react";

const mock = vi.hoisted(() => {
  return {
    user: { id: "me" } as { id: string } | undefined,
    drafts: [
      { dataPageId: "page", title: "Draft title", updatedAt: "2026-02-01" },
    ] as
      | Array<{ dataPageId: string; title: string; updatedAt: string }>
      | undefined,
    error: false,
    datasets: [] as Array<{ id: string }>,
    localDatasets: [] as Array<{ datasetId: string }>,
    local: vi.fn(async () => {
      return new Map();
    }),
  };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return mock.user;
    },
  };
});
vi.mock("@/clients/dataPages/drafts/dataPageDraftQueries", () => {
  return {
    useDataPageDraftSummaries: () => {
      return {
        data: mock.drafts,
        error: mock.error || !mock.drafts ? new Error("failed") : null,
      };
    },
  };
});
vi.mock(
  "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient",
  () => {
    return { DataPageDraftClient: { getLocalDrafts: mock.local } };
  },
);
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [mock.datasets];
      },
    },
  };
});
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      useGetAll: () => {
        return [mock.localDatasets];
      },
    },
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      useGetAll: () => {
        return [[]];
      },
    },
  };
});

it("uses readable draft metadata and does not call a converted page offline ready without its cached draft", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const page = createPartialDoubleForTest<DataPage.T>({
    id: "page" as DataPage.Id,
    name: "Old name",
    ownerId: "me" as DataPage.T["ownerId"],
    updatedAt: "2026-01-01",
    config: { legacy: true },
  });
  const wrapper = ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
  const { result, rerender } = renderHook(
    () => {
      return useDataPageRows({
        dataPages: [page],
        workspaceId: "workspace" as DataPage.T["workspaceId"],
      });
    },
    { wrapper },
  );
  await waitFor(() => {
    return expect(mock.local).toHaveBeenCalled();
  });
  expect(result.current.rows[0]?.title).toBe("Draft title");
  expect(result.current.rows[0]?.lastEditedAt).toBe("2026-02-01");
  expect(result.current.getOfflineStatus(result.current.rows[0]!)).toBe("none");
  expect(
    client
      .getQueryCache()
      .find({ queryKey: ["local-drafts", "workspace", "me"] }),
  ).toBeDefined();
  mock.user = undefined;
  rerender();
  expect(result.current.getOfflineStatus(result.current.rows[0]!)).toBe("none");
});

it("falls back to the page name and date when draft summaries fail", () => {
  mock.user = { id: "me" };
  mock.drafts = undefined;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const page = createPartialDoubleForTest<DataPage.T>({
    id: "page",
    name: "Page name",
    ownerId: "me",
    updatedAt: "2026-01-01",
    config: {},
  });
  const wrapper = ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
  const { result } = renderHook(
    () => {
      return useDataPageRows({
        dataPages: [page],
        workspaceId: "workspace" as DataPage.T["workspaceId"],
      });
    },
    { wrapper },
  );
  expect(result.current.rows[0]?.title).toBe("Page name");
  expect(result.current.rows[0]?.lastEditedAt).toBe("2026-01-01");
});

it("discards cached draft metadata when its refetch fails", () => {
  mock.user = { id: "me" };
  mock.drafts = [
    { dataPageId: "page", title: "Stale draft", updatedAt: "2026-02-01" },
  ];
  mock.error = true;
  const client = new QueryClient();
  const page = createPartialDoubleForTest<DataPage.T>({
    id: "page",
    name: "Reader title",
    ownerId: "me",
    updatedAt: "2026-01-01",
    config: {},
  });
  const wrapper = ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
  const { result } = renderHook(
    () => {
      return useDataPageRows({
        dataPages: [page],
        workspaceId: "workspace" as DataPage.T["workspaceId"],
      });
    },
    { wrapper },
  );
  expect(result.current.rows[0]).toMatchObject({
    title: "Reader title",
    lastEditedAt: "2026-01-01",
  });
  mock.error = false;
});

it("refreshes the offline badge when another tab changes the account's cached draft", async () => {
  mock.user = { id: "me" };
  mock.drafts = [
    { dataPageId: "page", title: "Draft title", updatedAt: "2026-02-01" },
  ];
  mock.local.mockClear().mockResolvedValue(new Map());
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  const page = createPartialDoubleForTest<DataPage.T>({
    id: "page",
    name: "Page name",
    ownerId: "me",
    updatedAt: "2026-01-01",
    config: {},
  });
  const wrapper = ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
  const { result } = renderHook(
    () => {
      return useDataPageRows({
        dataPages: [page],
        workspaceId: "workspace" as DataPage.T["workspaceId"],
      });
    },
    { wrapper },
  );
  const badge = () => {
    return result.current.getOfflineStatus(result.current.rows[0]!);
  };
  await waitFor(() => {
    return expect(mock.local).toHaveBeenCalledOnce();
  });
  expect(badge()).toBe("none");
  mock.local.mockResolvedValue(
    new Map([["page", DataPageDocument.toJson(DataPageDocument.makeEmpty())]]),
  );
  const otherTab = new BroadcastChannel("avandar:data-page-offline-copy");
  try {
    otherTab.postMessage({ accountId: "someone-else", dataPageId: "page" });
    otherTab.postMessage({ accountId: "me", dataPageId: "elsewhere" });
    otherTab.postMessage({ accountId: "me", dataPageId: "page" });
    await waitFor(() => {
      return expect(badge()).toBe("full");
    });
    expect(mock.local).toHaveBeenCalledTimes(2);

    const newScan = Promise.withResolvers<Map<string, unknown>>();
    mock.local.mockReturnValueOnce(newScan.promise);
    otherTab.postMessage({ accountId: "me", dataPageId: "page" });
    await waitFor(() => {
      return expect(badge()).toBe("none");
    });
    await act(async () => {
      newScan.resolve(new Map());
      await newScan.promise;
    });
  } finally {
    otherTab.close();
  }
});

it("reads each workspace and local dataset ID once for a page list", () => {
  const ids = Array.from({ length: 100 }, (_, index) => {
    return `dataset-${String(index).padStart(3, "0")}`;
  });
  let workspaceReads = 0;
  let localReads = 0;
  mock.user = undefined;
  mock.drafts = [];
  mock.datasets = ids.map((id) => {
    return {
      get id() {
        workspaceReads += 1;
        return id;
      },
    };
  });
  mock.localDatasets = ids.map((id, index) => {
    return {
      get datasetId() {
        localReads += 1;
        return index === 1 ? "unrelated-dataset" : id;
      },
    };
  });
  const pages = Array.from({ length: 60 }, (_, index) => {
    return createPartialDoubleForTest<DataPage.T>({
      id: `page-${index}`,
      name: "Page",
      updatedAt: "2026-01-01",
      config: { sql: ids[index % 2] },
    });
  });
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
  try {
    const { result } = renderHook(
      () => {
        return useDataPageRows({
          dataPages: pages,
          workspaceId: "workspace" as DataPage.T["workspaceId"],
        });
      },
      { wrapper },
    );
    const statuses = result.current.rows.map(result.current.getOfflineStatus);
    const full = statuses.filter((status) => {
      return status === "full";
    });
    const missing = statuses.filter((status) => {
      return status === "none";
    });
    expect(full).toHaveLength(30);
    expect(missing).toHaveLength(30);
    expect({ workspaceReads, localReads }).toEqual({
      workspaceReads: 100,
      localReads: 100,
    });
  } finally {
    mock.datasets = [];
    mock.localDatasets = [];
  }
});

it("keeps a badge through focus rescans until its account's scan is invalidated", async () => {
  const userId = "me" as User.Id;
  const workspaceId = "workspace" as DataPage.T["workspaceId"];
  const page = createPartialDoubleForTest<DataPage.T>({
    id: "page" as DataPage.Id,
    name: "Page",
    ownerId: userId,
    updatedAt: "2026-01-01",
    config: { legacy: true },
  });
  mock.user = { id: userId };
  mock.drafts = [
    { dataPageId: page.id, title: "Draft title", updatedAt: "2026-02-01" },
  ];
  const cached = new Map([
    [page.id, DataPageDocument.toJson(DataPageDocument.makeEmpty())],
  ]);
  mock.local.mockClear().mockResolvedValue(cached);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const queryKey = LocalDraftCache.queryKey({ workspaceId, accountId: userId });
  const wrapper = ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
  const { result, rerender, unmount } = renderHook(
    () => {
      return useDataPageRows({ dataPages: [page], workspaceId });
    },
    { wrapper },
  );
  const badge = () => {
    return result.current.getOfflineStatus(result.current.rows[0]!);
  };
  const focusScan = Promise.withResolvers<typeof cached>();
  const invalidatedScan = Promise.withResolvers<typeof cached>();
  try {
    await waitFor(() => {
      return expect(badge()).toBe("full");
    });

    mock.local.mockReturnValueOnce(focusScan.promise);
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => {
      return expect(mock.local).toHaveBeenCalledTimes(2);
    });
    rerender();
    expect(badge()).toBe("full");

    mock.local.mockReturnValueOnce(invalidatedScan.promise);
    await act(async () => {
      void client.invalidateQueries({ queryKey, exact: true });
    });
    await waitFor(() => {
      return expect(badge()).toBe("none");
    });
    await act(async () => {
      focusScan.resolve(cached);
    });
    expect(badge()).toBe("none");

    await act(async () => {
      invalidatedScan.resolve(cached);
    });
    await waitFor(() => {
      return expect(badge()).toBe("full");
    });
  } finally {
    unmount();
    focusManager.setFocused(undefined);
  }
});
