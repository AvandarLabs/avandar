import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@/test-utils";
import { QueryWrapper } from "@/views/DataPageView/gadgets/__tests__/QueryWrapper";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { useFieldValues } from "./useFieldValues";

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: { id: "actor" } };
        },
      };
    },
  };
});

const TARGETS = [{ datasetId: "a", columnName: "county" }];

it("lists a field's values and searches them", async () => {
  const data = makeStubDataSource({ load: vi.fn() });
  vi.mocked(data.getFieldValues).mockResolvedValue({
    values: ["Kern"],
    hasMore: true,
  });
  const hook = renderHook(
    ({ search }) => {
      return useFieldValues({ data, targets: TARGETS, search, limit: 100 });
    },
    { initialProps: { search: "" }, wrapper: QueryWrapper },
  );
  await waitFor(() => {
    return expect(hook.result.current.values).toEqual(["Kern"]);
  });
  expect(hook.result.current.hasMore).toBe(true);
  hook.rerender({ search: "ker" });
  await waitFor(() => {
    return expect(data.getFieldValues).toHaveBeenLastCalledWith({
      targets: TARGETS,
      search: "ker",
      limit: 100,
    });
  });
});

it("reads again after it was last shown", async () => {
  const data = makeStubDataSource({ load: vi.fn() });
  vi.mocked(data.getFieldValues).mockResolvedValue({
    values: ["Kern"],
    hasMore: false,
  });
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  });
  const show = () => {
    return renderHook(
      () => {
        return useFieldValues({ data, targets: TARGETS, limit: 100 });
      },
      {
        wrapper: ({ children }) => {
          return (
            <QueryClientProvider client={client}>
              {children}
            </QueryClientProvider>
          );
        },
      },
    );
  };
  const first = show();
  await waitFor(() => {
    return expect(first.result.current.isLoading).toBe(false);
  });
  first.unmount();
  await waitFor(() => {
    return expect(client.getQueryCache().getAll()).toHaveLength(0);
  });
  show();
  await waitFor(() => {
    return expect(data.getFieldValues).toHaveBeenCalledTimes(2);
  });
});

it("says when the values cannot be read, and reads them again", async () => {
  const data = makeStubDataSource({ load: vi.fn() });
  vi.mocked(data.getFieldValues)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ values: ["Kern"], hasMore: false });
  const hook = renderHook(
    () => {
      return useFieldValues({ data, targets: TARGETS, limit: 100 });
    },
    { wrapper: QueryWrapper },
  );
  await waitFor(() => {
    return expect(hook.result.current.hasFailed).toBe(true);
  });
  expect(hook.result.current.isLoading).toBe(false);
  act(() => {
    hook.result.current.retry();
  });
  await waitFor(() => {
    return expect(hook.result.current.values).toEqual(["Kern"]);
  });
  expect(hook.result.current.hasFailed).toBe(false);
});
