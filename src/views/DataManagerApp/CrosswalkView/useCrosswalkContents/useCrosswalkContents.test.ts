// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { useCrosswalkContents } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkContents/useCrosswalkContents";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";

type QueryState = {
  data: unknown;
  isFetchedAfterMount: boolean;
  fetchStatus: "fetching" | "paused" | "idle";
  isLoadingError: boolean;
};

const CROSSWALK_ID = "cccccccc-0000-4000-8000-000000000001" as Crosswalk.Id;
const CROSSWALK = {
  id: CROSSWALK_ID,
  name: "Measles line lists",
} as Crosswalk.T;

const mocks = vi.hoisted(() => {
  return {
    queries: {} as Record<string, QueryState>,
    args: {} as Record<string, unknown>,
  };
});

function _settled(data: unknown): QueryState {
  return {
    data,
    isFetchedAfterMount: true,
    fetchStatus: "idle",
    isLoadingError: false,
  };
}

function _mockQuery({
  name,
  fallback,
}: Readonly<{ name: string; fallback: unknown }>) {
  return (args: unknown) => {
    mocks.args[name] = args;
    const query = mocks.queries[name] ?? _settled(fallback);
    return [query.data, query.data === undefined, query];
  };
}

function _mockClient(name: string) {
  return { useGetAll: _mockQuery({ name: name, fallback: [] }) };
}

vi.mock("@/clients/crosswalks/CrosswalkClient", () => {
  return {
    CrosswalkClient: {
      ..._mockClient("crosswalks"),
      useListMappings: _mockQuery({ name: "mappings", fallback: [] }),
      useCountHiddenLayouts: _mockQuery({
        name: "hiddenLayoutCount",
        fallback: 0,
      }),
    },
  };
});
vi.mock("@/clients/crosswalks/CrosswalkColumnClient", () => {
  return { CrosswalkColumnClient: _mockClient("columns") };
});
vi.mock("@/clients/crosswalks/CrosswalkLayoutClient", () => {
  return { CrosswalkLayoutClient: _mockClient("layouts") };
});
vi.mock("@/clients/crosswalks/CrosswalkDatasetClient", () => {
  return { CrosswalkDatasetClient: _mockClient("datasets") };
});

function _render() {
  return renderHook(() => {
    return useCrosswalkContents(CROSSWALK_ID);
  }).result.current;
}

describe("useCrosswalkContents", () => {
  beforeEach(() => {
    mocks.queries = { crosswalks: _settled([CROSSWALK]) };
    mocks.args = {};
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is ready with every table once each has fetched since mount", () => {
    const result = _render();

    expect(result.status).toBe("ready");
    expect(result.contents).toEqual({
      crosswalk: CROSSWALK,
      columns: [],
      layouts: [],
      datasets: [],
      mappings: [],
      hiddenLayoutCount: 0,
    });
    expect(mocks.args.hiddenLayoutCount).toMatchObject({
      crosswalkId: CROSSWALK_ID,
    });
    expect(mocks.args.crosswalks).toMatchObject({
      where: { id: { eq: CROSSWALK_ID } },
    });
    expect(mocks.args.mappings).toMatchObject({
      crosswalkId: CROSSWALK_ID,
    });
  });

  it("waits while a cached table is still refetching", () => {
    mocks.queries.layouts = {
      data: [],
      isFetchedAfterMount: false,
      fetchStatus: "fetching",
      isLoadingError: false,
    };

    expect(_render()).toEqual({ status: "loading", contents: undefined });
  });

  it("uses the cache while offline", () => {
    mocks.queries.layouts = {
      data: [],
      isFetchedAfterMount: false,
      fetchStatus: "paused",
      isLoadingError: false,
    };

    expect(_render().status).toBe("ready");
  });

  it("says missing when no crosswalk has the id", () => {
    mocks.queries.crosswalks = _settled([]);
    mocks.queries.hiddenLayoutCount = {
      ..._settled(undefined),
      isLoadingError: true,
    };

    expect(_render()).toEqual({ status: "missing", contents: undefined });
  });

  it("opens locally available rows while the offline count is paused without data", () => {
    mocks.queries.hiddenLayoutCount = {
      data: undefined,
      isFetchedAfterMount: false,
      fetchStatus: "paused",
      isLoadingError: false,
    };

    expect(_render()).toMatchObject({
      status: "ready",
      contents: { crosswalk: CROSSWALK, hiddenLayoutCount: undefined },
    });
  });

  it.each([undefined, 0])(
    "opens on a cold offline start without using the cached count %s",
    (count) => {
      vi.stubGlobal("navigator", { onLine: false });
      mocks.queries.hiddenLayoutCount = {
        ..._settled(count),
        isFetchedAfterMount: false,
      };

      expect(_render()).toMatchObject({
        status: "ready",
        contents: { crosswalk: CROSSWALK, hiddenLayoutCount: undefined },
      });
      expect(mocks.args.hiddenLayoutCount).toMatchObject({
        useQueryOptions: { enabled: false },
      });
    },
  );

  it("keeps local contents mounted while the count is pending or fails after reconnect", () => {
    vi.stubGlobal("navigator", { onLine: false });
    mocks.queries.hiddenLayoutCount = {
      ..._settled(undefined),
      isFetchedAfterMount: false,
      fetchStatus: "paused",
    };
    const { result, rerender } = renderHook(() => {
      return useCrosswalkContents(CROSSWALK_ID);
    });
    expect(result.current.status).toBe("ready");

    mocks.queries.hiddenLayoutCount = {
      ...mocks.queries.hiddenLayoutCount,
      fetchStatus: "fetching",
    };
    act(() => {
      vi.stubGlobal("navigator", { onLine: true });
      window.dispatchEvent(new Event("online"));
    });
    rerender();
    expect(result.current).toMatchObject({
      status: "ready",
      contents: { hiddenLayoutCount: undefined },
    });
    expect(mocks.args.hiddenLayoutCount).toMatchObject({
      useQueryOptions: { enabled: true },
    });

    mocks.queries.hiddenLayoutCount = {
      ..._settled(undefined),
      isLoadingError: true,
    };
    rerender();
    expect(result.current.status).toBe("ready");

    mocks.queries.hiddenLayoutCount = _settled(2);
    rerender();
    expect(result.current.contents?.hiddenLayoutCount).toBe(2);
  });

  it("says failed when a table could not be read", () => {
    mocks.queries.columns = {
      data: undefined,
      isFetchedAfterMount: true,
      fetchStatus: "idle",
      isLoadingError: true,
    };

    expect(_render()).toEqual({ status: "failed", contents: undefined });
  });

  it("waits for the hidden-layout count before it is ready", () => {
    mocks.queries.hiddenLayoutCount = {
      data: undefined,
      isFetchedAfterMount: false,
      fetchStatus: "fetching",
      isLoadingError: false,
    };

    expect(_render()).toEqual({ status: "loading", contents: undefined });
  });

  it("carries the hidden-layout count into the contents", () => {
    mocks.queries.hiddenLayoutCount = _settled(2);

    expect(_render().contents?.hiddenLayoutCount).toBe(2);
  });

  it("says failed when the hidden-layout count could not be read", () => {
    mocks.queries.hiddenLayoutCount = {
      data: undefined,
      isFetchedAfterMount: true,
      fetchStatus: "idle",
      isLoadingError: true,
    };

    expect(_render()).toEqual({ status: "failed", contents: undefined });
  });
});
