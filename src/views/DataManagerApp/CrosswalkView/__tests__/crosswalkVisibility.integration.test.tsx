import { I18nProvider } from "@lingui/react";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrosswalkClient } from "@/clients/crosswalks/CrosswalkClient";
import { i18n } from "@/i18n/i18n";
import { act, renderHook, waitFor } from "@/test-utils";
import {
  BRONX,
  CROSSWALK_ID,
  getColumn,
  getLayoutOf,
  makeSeededState,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import {
  canChangeReference,
  isCrosswalkDirty,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer";
import { useCrosswalkContents } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkContents/useCrosswalkContents";
import { useCrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { ReactNode } from "react";

const rpc = vi.hoisted(() => {
  return { countHiddenLayouts: vi.fn<() => Promise<number>>(), save: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          from: vi.fn(),
          rpc: (name: string) => {
            return {
              throwOnError: async () => {
                const handler =
                  name === "rpc_crosswalks__count_hidden_layouts"
                    ? rpc.countHiddenLayouts
                    : rpc.save;
                return { data: await handler() };
              },
            };
          },
        };
      },
    },
  };
});

function _settledRows<T>(data: T) {
  return [
    data,
    false,
    { data, isFetchedAfterMount: true, fetchStatus: "idle" },
  ];
}

vi.mock("@/clients/crosswalks/CrosswalkClient", async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import("@/clients/crosswalks/CrosswalkClient")
    >();
  return {
    CrosswalkClient: {
      ...original.CrosswalkClient,
      useGetAll: () => {
        return _settledRows([{ id: CROSSWALK_ID, name: "Measles line lists" }]);
      },
      useListMappings: () => {
        return _settledRows([]);
      },
    },
  };
});

function _localClient(name: string) {
  return {
    getClientName: () => {
      return name;
    },
    useGetAll: () => {
      return _settledRows([]);
    },
  };
}

vi.mock("@/clients/crosswalks/CrosswalkColumnClient", () => {
  return {
    CrosswalkColumnClient: _localClient("CrosswalkColumnClient"),
  };
});
vi.mock("@/clients/crosswalks/CrosswalkDatasetClient", () => {
  return {
    CrosswalkDatasetClient: _localClient("CrosswalkDatasetClient"),
  };
});
vi.mock("@/clients/crosswalks/CrosswalkLayoutClient", () => {
  return {
    CrosswalkLayoutClient: _localClient("CrosswalkLayoutClient"),
  };
});
vi.mock("@/clients/crosswalks/CrosswalkMappingClient", () => {
  return {
    CrosswalkMappingClient: _localClient("CrosswalkMappingClient"),
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "demo" };
    },
  };
});
vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return {
    useCurrentUserProfile: () => {
      return [{ userId: "user-1", profileId: "profile-1" }];
    },
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<object>()),
    useNavigate: vi.fn,
    useSearch: () => {
      return {};
    },
  };
});

const COUNT_KEY = CrosswalkClient.QueryKeys.countHiddenLayouts({
  crosswalkId: CROSSWALK_ID,
});

function _createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnReconnect: false } },
  });
}

function _createWrapper(queryClient: QueryClient) {
  return ({ children }: Readonly<{ children: ReactNode }>) => {
    return (
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </I18nProvider>
    );
  };
}

/** Opens the editor with the hidden-layout count from the contents hook. */
function useVisibilityFlow(initialDraft: CrosswalkDraft.T) {
  const { contents } = useCrosswalkContents(CROSSWALK_ID);
  return useCrosswalkFlow({
    crosswalkId: CROSSWALK_ID,
    initialDraft: {
      ...initialDraft,
      hiddenLayoutCount: contents?.hiddenLayoutCount,
    },
    isSaved: true,
  });
}

function _reconnect(): void {
  act(() => {
    vi.stubGlobal("navigator", { onLine: true });
    onlineManager.setOnline(true);
    window.dispatchEvent(new Event("online"));
  });
}

describe("crosswalk editor visibility", () => {
  beforeEach(() => {
    rpc.countHiddenLayouts.mockReset();
    rpc.save.mockReset();
    onlineManager.setOnline(true);
    vi.stubGlobal("navigator", { onLine: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("keeps the save's hidden count when an older reconnect read finishes later", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const queryClient = _createQueryClient();
    const reconnectCount = Promise.withResolvers<number>();
    const savedCount = Promise.withResolvers<number>();
    rpc.countHiddenLayouts
      .mockReturnValueOnce(reconnectCount.promise)
      .mockReturnValueOnce(savedCount.promise);
    const seeded = makeSeededState();
    const reference = getLayoutOf(seeded, BRONX.id);
    const column = getColumn(seeded, "sex");
    rpc.save.mockResolvedValue([
      { hidden_layout_count: 1, hidden_layout_ids: [reference.id] },
    ]);
    const { result } = renderHook(
      () => {
        return useVisibilityFlow(seeded.draft);
      },
      { wrapper: _createWrapper(queryClient) },
    );

    expect(rpc.countHiddenLayouts).not.toHaveBeenCalled();
    _reconnect();
    await waitFor(() => {
      return expect(rpc.countHiddenLayouts).toHaveBeenCalledTimes(1);
    });
    await act(async () => {
      expect(
        await result.current.dispatchAndSave({
          type: "dataset_removed",
          datasetId: BRONX.id,
        }),
      ).toBe(true);
    });
    await act(async () => {
      reconnectCount.resolve(0);
      await reconnectCount.promise;
    });
    await waitFor(() => {
      return expect(rpc.countHiddenLayouts).toHaveBeenCalledTimes(2);
    });
    expect(result.current.state.draft.hiddenLayoutCount).toBe(1);
    expect(canChangeReference(result.current.state.draft)).toBe(false);
    act(() => {
      return result.current.dispatch({
        type: "column_removed",
        columnId: column.id,
      });
    });
    expect(result.current.state.draft.columns).toContain(column);

    await act(async () => {
      savedCount.resolve(1);
      await savedCount.promise;
    });
    await waitFor(() => {
      return expect(queryClient.getQueryData(COUNT_KEY)).toBe(1);
    });
    expect(result.current.state.draft.hiddenLayoutCount).toBe(1);
  });

  it("keeps a local rename when the count becomes known after reconnect", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const queryClient = _createQueryClient();
    const seeded = makeSeededState();
    rpc.countHiddenLayouts.mockResolvedValueOnce(0);
    const { result } = renderHook(
      () => {
        return useVisibilityFlow(seeded.draft);
      },
      { wrapper: _createWrapper(queryClient) },
    );
    act(() => {
      result.current.dispatch({ type: "renamed", name: "Local name" });
    });

    _reconnect();

    await waitFor(() => {
      expect(result.current.state.draft).toMatchObject({
        name: "Local name",
        hiddenLayoutCount: 0,
      });
    });
    expect(isCrosswalkDirty(result.current.state)).toBe(true);
  });

  it("ends loading after a cached count refresh fails and waits for a fresh read on reopen", async () => {
    const queryClient = _createQueryClient();
    queryClient.setQueryData(COUNT_KEY, 0);
    rpc.countHiddenLayouts.mockRejectedValueOnce(new Error("Network error"));
    const wrapper = _createWrapper(queryClient);
    const firstOpen = renderHook(
      () => {
        return useCrosswalkContents(CROSSWALK_ID);
      },
      {
        wrapper,
      },
    );

    await waitFor(() => {
      expect(firstOpen.result.current).toEqual({
        status: "failed",
        contents: undefined,
      });
    });
    firstOpen.unmount();

    const freshCount = Promise.withResolvers<number>();
    rpc.countHiddenLayouts.mockReturnValueOnce(freshCount.promise);
    const reopen = renderHook(
      () => {
        return useCrosswalkContents(CROSSWALK_ID);
      },
      {
        wrapper,
      },
    );
    expect(reopen.result.current.status).toBe("loading");
    await act(async () => {
      freshCount.resolve(2);
      await freshCount.promise;
    });
    await waitFor(() => {
      expect(reopen.result.current).toMatchObject({
        status: "ready",
        contents: { hiddenLayoutCount: 2 },
      });
    });
  });

  it.each([undefined, 0])(
    "keeps offline rows open if the reconnect count fails with cache %s",
    async (cachedCount) => {
      vi.stubGlobal("navigator", { onLine: false });
      const queryClient = _createQueryClient();
      queryClient.setQueryData(COUNT_KEY, cachedCount);
      rpc.countHiddenLayouts.mockRejectedValueOnce(new Error("Network error"));
      const { result } = renderHook(
        () => {
          return useCrosswalkContents(CROSSWALK_ID);
        },
        {
          wrapper: _createWrapper(queryClient),
        },
      );

      expect(result.current).toMatchObject({
        status: "ready",
        contents: { hiddenLayoutCount: undefined },
      });
      expect(rpc.countHiddenLayouts).not.toHaveBeenCalled();
      _reconnect();
      await waitFor(() => {
        return expect(queryClient.getQueryState(COUNT_KEY)?.status).toBe(
          "error",
        );
      });
      expect(result.current).toMatchObject({
        status: "ready",
        contents: { hiddenLayoutCount: undefined },
      });
    },
  );
});
