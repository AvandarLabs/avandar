/** Verifies query refresh and source isolation in one mounted gadget. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@/test-utils";
import { describe, expect, it, vi } from "vitest";
import { useGadgetResult } from "./useGadgetResult";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetDataSource, GadgetLoad } from "../../GadgetDataSource.types";
import type { ReactNode } from "react";

const block: DataPageDocument.GadgetBlock = { id: "b", type: "gadget", kind: "number", settings: { query: { sql: "first" } } };
const ready: GadgetLoad = { status: "ready", result: { type: "map" } };
function _source(key: string, load: GadgetDataSource["load"]): GadgetDataSource { return { key, load, getFields: vi.fn(), getFieldValues: vi.fn(), getMapSource: vi.fn() }; }
function _wrapper({ children }: { children: ReactNode }): ReactNode { return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>; }
describe("useGadgetResult", () => {
  it("keeps same-source data during settings refresh but never across sources", async () => {
    const first = _source("workspace-a", vi.fn().mockResolvedValueOnce(ready).mockImplementation(() => new Promise(() => {})));
    const second = _source("workspace-b", vi.fn().mockImplementation(() => new Promise(() => {})));
    const { result, rerender } = renderHook((props) => useGadgetResult({ ...props, filters: [], isReady: true }), { initialProps: { block, data: first }, wrapper: _wrapper });
    await waitFor(() => expect(result.current.load).toEqual(ready));
    const changed = { ...block, settings: { query: { sql: "second" } } };
    rerender({ block: changed, data: first });
    expect(result.current.load).toEqual(ready);
    expect(result.current.isLoading).toBe(true);
    rerender({ block: changed, data: second });
    expect(result.current.load).toBeUndefined();
  });
  it("does not load an unready block", () => {
    const data = _source("workspace", vi.fn());
    renderHook(() => useGadgetResult({ block, data, filters: [], isReady: false }), { wrapper: _wrapper });
    expect(data.load).not.toHaveBeenCalled();
  });
});
