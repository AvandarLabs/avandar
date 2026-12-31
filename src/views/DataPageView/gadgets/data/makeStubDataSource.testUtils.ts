import { vi } from "vitest";
import type { GadgetDataSource } from "../GadgetDataSource.types";

/** Creates a mock source for gadget and reader tests. */
export function makeStubDataSource({
  load,
}: Readonly<{ load: GadgetDataSource["load"] }>): GadgetDataSource {
  return {
    key: "stub",
    load: vi.fn(load),
    getFields: vi.fn().mockResolvedValue({ datasets: {}, caseTypes: {} }),
    getFieldValues: vi.fn().mockResolvedValue({ values: [], hasMore: false }),
    getMapSource: vi.fn(),
  };
}
