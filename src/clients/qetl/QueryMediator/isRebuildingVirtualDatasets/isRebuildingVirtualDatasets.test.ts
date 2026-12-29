import { describe, expect, it, vi } from "vitest";
import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";

describe("isRebuildingVirtualDatasets", () => {
  it.each([
    [false, "an ordinary query", {}],
    [true, "a query that asks for it", { rebuildVirtualDatasets: true }],
    [
      true,
      "a query that checks its sources",
      { assertQueryRelations: vi.fn() },
    ],
  ])("returns %s for %s", (expected, _, options) => {
    expect(isRebuildingVirtualDatasets(options)).toBe(expected);
  });
});
