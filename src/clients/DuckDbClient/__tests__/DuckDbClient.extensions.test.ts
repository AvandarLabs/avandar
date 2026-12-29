import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  importDuckDbModules,
  queryMock,
  resetDuckDbOwnershipMocks,
  stubWorker,
} from "./DuckDbClient.ownership.fixtures";

/** Fails the first fetch of an extension, then lets later ones through. */
function _failFirstLoad(extensionName: "excel" | "spatial"): {
  getLoadCount: () => number;
} {
  let loadCount = 0;
  queryMock.mockImplementation(async (sql: string) => {
    if (sql === `LOAD ${extensionName};`) {
      loadCount += 1;
      if (loadCount === 1) {
        throw new Error("Failed to fetch");
      }
    }
  });
  return {
    getLoadCount: () => {
      return loadCount;
    },
  };
}

describe("DuckDbClient optional extensions", () => {
  beforeEach(() => {
    vi.resetModules();
    resetDuckDbOwnershipMocks();
    stubWorker();
  });

  it("fetches the Excel reader again after a failed fetch, then keeps it", async () => {
    const { getLoadCount } = _failFirstLoad("excel");
    const { DuckDbClient } = await importDuckDbModules();
    const whileOffline = await Promise.all([
      DuckDbClient.ensureExcel(),
      DuckDbClient.ensureExcel(),
    ]);
    expect(whileOffline).toEqual([false, false]);
    expect(await DuckDbClient.ensureExcel()).toBe(true);
    expect(await DuckDbClient.ensureExcel()).toBe(true);
    expect(getLoadCount()).toBe(2);
  });

  it("does not fetch spatial again after a failed fetch", async () => {
    const { getLoadCount } = _failFirstLoad("spatial");
    const { DuckDbClient } = await importDuckDbModules();
    expect(await DuckDbClient.ensureSpatial()).toBe(false);
    expect(await DuckDbClient.ensureSpatial()).toBe(false);
    expect(getLoadCount()).toBe(1);
  });
});
