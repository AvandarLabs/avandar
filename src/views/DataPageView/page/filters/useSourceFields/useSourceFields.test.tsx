import { beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { QueryWrapper } from "@/views/DataPageView/gadgets/__tests__/QueryWrapper";
import { useSourceFields } from "./useSourceFields";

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

const SOURCES = { datasetIds: ["a"], caseTypeIds: [], mapIds: [] };
const FIELDS = { datasets: { a: ["county"] }, caseTypes: {} };
const load = vi.fn();

beforeEach(() => {
  load.mockReset();
});

it("loads the fields of the sources it is given", async () => {
  const data = makeStubDataSource({ load });
  vi.mocked(data.getFields).mockResolvedValue(FIELDS);
  const hook = renderHook(
    () => {
      return useSourceFields({ data, sources: SOURCES, isEnabled: true });
    },
    { wrapper: QueryWrapper },
  );
  expect(hook.result.current.isLoading).toBe(true);
  await waitFor(() => {
    return expect(hook.result.current.fields).toEqual(FIELDS);
  });
  expect(hook.result.current.isLoading).toBe(false);
  expect(data.getFields).toHaveBeenCalledWith(SOURCES);
});

it("asks for nothing while it is not wanted", () => {
  const data = makeStubDataSource({ load });
  const hook = renderHook(
    () => {
      return useSourceFields({ data, sources: SOURCES, isEnabled: false });
    },
    { wrapper: QueryWrapper },
  );
  expect(hook.result.current.isLoading).toBe(false);
  expect(data.getFields).not.toHaveBeenCalled();
});

it("reads again after it was last shown", async () => {
  const data = makeStubDataSource({ load: vi.fn() });
  vi.mocked(data.getFields).mockResolvedValue(FIELDS);
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  });
  const show = () => {
    return renderHook(
      () => {
        return useSourceFields({ data, sources: SOURCES, isEnabled: true });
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
    return expect(data.getFields).toHaveBeenCalledTimes(2);
  });
});
