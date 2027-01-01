/** Verifies query refresh and source isolation in one mounted gadget. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@/test-utils";
import { useGadgetResult } from "./useGadgetResult";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "../../GadgetDataSource.types";
import type { ReactNode } from "react";

const identity = vi.hoisted(() => {
  return { actor: "actor-a" as string | undefined };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return {
            user: identity.actor ? { id: identity.actor } : undefined,
          };
        },
      };
    },
  };
});
const block: DataPageDocument.GadgetBlock = {
  id: "b",
  type: "gadget",
  kind: "number",
  settings: { query: { sql: "first" } },
};
const ready: GadgetLoad = { status: "ready", result: { type: "map" } };
function _source({
  key,
  load,
}: {
  key: string;
  load: GadgetDataSource["load"];
}): GadgetDataSource {
  return {
    key,
    load,
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  };
}
function _wrapper({ children }: { children: ReactNode }): ReactNode {
  return (
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {children}
    </QueryClientProvider>
  );
}
describe("useGadgetResult", () => {
  it("isolates same-workspace actors even with a fresh shared cache and removes unobserved data", async () => {
    identity.actor = "actor-a";
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
      },
    });
    const wrapper = ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    };
    const load = vi
      .fn()
      .mockResolvedValueOnce(ready)
      .mockResolvedValueOnce({ status: "empty" });
    const data = _source({ key: "workspace", load });
    const hook = renderHook(
      () => {
        return useGadgetResult({ block, data, filters: [], isReady: true });
      },
      { wrapper },
    );
    await waitFor(() => {
      return expect(hook.result.current.load).toEqual(ready);
    });
    identity.actor = "actor-b";
    hook.rerender();
    expect(hook.result.current.load).toBeUndefined();
    await waitFor(() => {
      return expect(hook.result.current.load).toEqual({ status: "empty" });
    });
    expect(load).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      return expect(client.getQueryCache().getAll()).toHaveLength(1);
    });
    hook.unmount();
    await waitFor(() => {
      return expect(client.getQueryCache().getAll()).toHaveLength(0);
    });
  });
  it("refetches failed results on remount and never uses them as placeholders", async () => {
    identity.actor = "actor-a";
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    };
    const failed: GadgetLoad = { status: "unavailable", reason: "failed" };
    const load = vi
      .fn()
      .mockResolvedValueOnce(failed)
      .mockImplementation(() => {
        return new Promise(() => {});
      });
    const data = _source({ key: "workspace", load });
    const useResult = () => {
      return useGadgetResult({ block, data, filters: [], isReady: true });
    };
    const first = renderHook(useResult, { wrapper });
    await waitFor(() => {
      return expect(first.result.current.load).toEqual(failed);
    });
    const second = renderHook(useResult, { wrapper });
    await waitFor(() => {
      return expect(load).toHaveBeenCalledTimes(2);
    });
    second.unmount();
    first.unmount();
    const changed = { ...block, settings: { query: { sql: "next" } } };
    const other = renderHook(
      ({ current }) => {
        return useGadgetResult({
          block: current,
          data,
          filters: [],
          isReady: true,
        });
      },
      { initialProps: { current: block }, wrapper },
    );
    other.rerender({ current: changed });
    expect(other.result.current.load).toBeUndefined();
  });
  it("does not retain a failed result when settings change", async () => {
    const failed: GadgetLoad = { status: "unavailable", reason: "failed" };
    const data = _source({
      key: "workspace",
      load: vi
        .fn()
        .mockResolvedValueOnce(failed)
        .mockImplementation(() => {
          return new Promise(() => {});
        }),
    });
    const hook = renderHook(
      ({ current }) => {
        return useGadgetResult({
          block: current,
          data,
          filters: [],
          isReady: true,
        });
      },
      { initialProps: { current: block }, wrapper: _wrapper },
    );
    await waitFor(() => {
      return expect(hook.result.current.load).toEqual(failed);
    });
    hook.rerender({
      current: { ...block, settings: { query: { sql: "next" } } },
    });
    expect(hook.result.current.load).toBeUndefined();
  });
  it("preserves fresh successful cache on an additional mount", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    };
    const load = vi.fn().mockResolvedValue(ready);
    const data = _source({ key: "workspace", load });
    const useResult = () => {
      return useGadgetResult({ block, data, filters: [], isReady: true });
    };
    const first = renderHook(useResult, { wrapper });
    await waitFor(() => {
      return expect(first.result.current.load).toEqual(ready);
    });
    const second = renderHook(useResult, { wrapper });
    expect(second.result.current.load).toEqual(ready);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("keeps same-source data during settings refresh but never across sources", async () => {
    const first = _source({
      key: "workspace-a",
      load: vi
        .fn()
        .mockResolvedValueOnce(ready)
        .mockImplementation(() => {
          return new Promise(() => {});
        }),
    });
    const second = _source({
      key: "workspace-b",
      load: vi.fn().mockImplementation(() => {
        return new Promise(() => {});
      }),
    });
    const { result, rerender } = renderHook(
      (props) => {
        return useGadgetResult({ ...props, filters: [], isReady: true });
      },
      { initialProps: { block, data: first }, wrapper: _wrapper },
    );
    await waitFor(() => {
      return expect(result.current.load).toEqual(ready);
    });
    expect(result.current.isPlaceholderData).toBe(false);
    const changed = { ...block, settings: { query: { sql: "second" } } };
    rerender({ block: changed, data: first });
    expect(result.current.load).toEqual(ready);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isPlaceholderData).toBe(true);
    rerender({ block: changed, data: second });
    expect(result.current.load).toBeUndefined();
    expect(result.current.isPlaceholderData).toBe(false);
  });
  it("does not load an unready block", () => {
    const data = _source({ key: "workspace", load: vi.fn() });
    renderHook(
      () => {
        return useGadgetResult({ block, data, filters: [], isReady: false });
      },
      { wrapper: _wrapper },
    );
    expect(data.load).not.toHaveBeenCalled();
  });
});

it.each([
  { ...block, kind: "embed", settings: { url: "https://example.org" } },
  {
    ...block,
    kind: "static_table",
    settings: { rows: [["Kern"]], hasHeaderRow: false },
  },
])("is ready immediately without loading $kind", (current) => {
  const data = _source({ key: "workspace", load: vi.fn() });
  const { result } = renderHook(
    () => {
      return useGadgetResult({
        block: current,
        data,
        filters: [],
        isReady: true,
      });
    },
    { wrapper: _wrapper },
  );
  expect(result.current).toMatchObject({
    load: { status: "ready", result: { type: "none" } },
    isLoading: false,
    isPlaceholderData: false,
  });
  expect(data.load).not.toHaveBeenCalled();
});
