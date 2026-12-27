import { describe, expect, it, vi } from "vitest";
import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";

describe("isRebuildingVirtualDatasets", () => {
  it.each([
    ["an ordinary query", {}, false],
    ["a query that asks for it", { rebuildVirtualDatasets: true }, true],
    [
      "a query that checks its sources",
      { assertQueryRelations: vi.fn() },
      true,
    ],
  ])("answers for %s", (_, options, expected) => {
    expect(isRebuildingVirtualDatasets(options)).toBe(expected);
  });
});
