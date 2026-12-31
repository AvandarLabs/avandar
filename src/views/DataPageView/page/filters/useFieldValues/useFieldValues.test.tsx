import { expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { QueryWrapper } from "@/views/DataPageView/gadgets/__tests__/QueryWrapper";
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
