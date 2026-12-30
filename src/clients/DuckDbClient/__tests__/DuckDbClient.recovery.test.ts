import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createDuckDbSpatialAvailabilityStore } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import {
  createDeferred,
  queryMock,
  resetDuckDbOwnershipMocks,
  resetMock,
  stubWorker,
} from "./DuckDbClient.ownership.fixtures";
import type { ILogger } from "@avandar/logger";

async function _makeManager() {
  const { makeDuckDbConnectionManager } =
    await import("@/clients/DuckDbClient/makeDuckDbConnectionManager");
  const spatialAvailability = createDuckDbSpatialAvailabilityStore();
  const logger = createPartialDoubleForTest<ILogger>({
    error: vi.fn(),
    log: vi.fn(),
    warn: vi.fn(),
  });
  const manager = makeDuckDbConnectionManager({
    logger,
    spatialAvailability,
  });
  return { logger, manager, spatialAvailability };
}

describe("DuckDbClient invalidation recovery", () => {
  beforeEach(() => {
    vi.resetModules();
    resetDuckDbOwnershipMocks();
    stubWorker();
  });

  it("returns false without starting DuckDB when getDb was never called", async () => {
    const { manager } = await _makeManager();

    expect(await manager.recoverDb()).toBe(false);
    expect(queryMock).not.toHaveBeenCalled();
    expect(resetMock).not.toHaveBeenCalled();
  });

  it("returns false and preserves connections and extensions when SELECT 1 succeeds", async () => {
    const { manager, spatialAvailability } = await _makeManager();
    const conn = await manager.connect();
    expect(await manager.ensureExcel()).toBe(true);
    expect(await manager.ensureSpatial()).toBe(true);
    expect(spatialAvailability.getSnapshot()).toBe("available");

    expect(await manager.recoverDb()).toBe(false);

    expect(resetMock).not.toHaveBeenCalled();
    expect(manager.openConnections.has(conn)).toBe(true);
    expect(spatialAvailability.getSnapshot()).toBe("available");

    queryMock.mockClear();
    expect(await manager.ensureExcel()).toBe(true);
    expect(await manager.ensureSpatial()).toBe(true);
    expect(queryMock).not.toHaveBeenCalled();
    await manager.closeConnection(conn);
    expect(conn.close).toHaveBeenCalledOnce();
  });

  it("resets once on invalidation, reloads parquet, drops stale connections, and clears extensions", async () => {
    const { manager, spatialAvailability } = await _makeManager();
    const preResetConn = await manager.connect();
    expect(await manager.ensureExcel()).toBe(true);
    expect(await manager.ensureSpatial()).toBe(true);
    expect(spatialAvailability.getSnapshot()).toBe("available");

    const resetStarted = createDeferred();
    const releaseReset = createDeferred();
    resetMock.mockImplementation(async () => {
      resetStarted.resolve();
      await releaseReset.promise;
    });
    queryMock.mockImplementation(async (sql: string) => {
      if (sql === "SELECT 1") {
        throw new Error("FATAL Error: database has been invalidated");
      }
    });

    const firstRecovery = manager.recoverDb();
    const secondRecovery = manager.recoverDb();
    await resetStarted.promise;

    let hasConnectedDuringReset = false;
    const postResetConnect = manager.connect().then((conn) => {
      hasConnectedDuringReset = true;
      return conn;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(hasConnectedDuringReset).toBe(false);

    queryMock.mockClear();
    releaseReset.resolve();
    expect(await Promise.all([firstRecovery, secondRecovery])).toEqual([
      true,
      true,
    ]);
    expect(resetMock).toHaveBeenCalledOnce();
    expect(queryMock).toHaveBeenCalledWith("LOAD parquet;");
    expect(spatialAvailability.getSnapshot()).toBe("loading");

    const postResetConn = await postResetConnect;
    expect(hasConnectedDuringReset).toBe(true);
    expect(postResetConn).not.toBe(preResetConn);

    await manager.closeConnection(preResetConn);
    expect(preResetConn.close).not.toHaveBeenCalled();

    await manager.closeConnection(postResetConn);
    expect(postResetConn.close).toHaveBeenCalledOnce();

    queryMock.mockClear();
    expect(await manager.ensureExcel()).toBe(true);
    expect(await manager.ensureSpatial()).toBe(true);
    expect(queryMock).toHaveBeenCalledWith("LOAD excel;");
    expect(queryMock).toHaveBeenCalledWith("LOAD spatial;");
    expect(spatialAvailability.getSnapshot()).toBe("available");
  });

  it("resets spatial availability from unavailable to loading on recovery so spatial can reload", async () => {
    const { manager, spatialAvailability } = await _makeManager();
    await manager.getDb();

    let isInvalidated = true;
    queryMock.mockImplementation(async (sql: string) => {
      if (isInvalidated && (sql === "LOAD spatial;" || sql === "SELECT 1")) {
        throw new Error("FATAL Error: database has been invalidated");
      }
    });
    resetMock.mockImplementation(async () => {
      isInvalidated = false;
    });

    expect(await manager.ensureSpatial()).toBe(false);
    expect(spatialAvailability.getSnapshot()).toBe("unavailable");

    expect(await manager.recoverDb()).toBe(true);
    expect(spatialAvailability.getSnapshot()).toBe("loading");

    queryMock.mockClear();
    expect(await manager.ensureSpatial()).toBe(true);
    expect(queryMock).toHaveBeenCalledWith("LOAD spatial;");
    expect(spatialAvailability.getSnapshot()).toBe("available");
  });

  it("retries an in-flight ensureSpatial after recovery and settles spatial availability to available", async () => {
    const { manager, spatialAvailability } = await _makeManager();
    await manager.getDb();

    const spatialStarted = createDeferred();
    const releaseSpatial = createDeferred();
    let isInvalidated = true;
    queryMock.mockImplementation(async (sql: string) => {
      if (isInvalidated && sql === "LOAD spatial;") {
        spatialStarted.resolve();
        await releaseSpatial.promise;
        throw new Error("FATAL Error: database has been invalidated");
      }
      if (isInvalidated && sql === "SELECT 1") {
        throw new Error("FATAL Error: database has been invalidated");
      }
    });
    resetMock.mockImplementation(async () => {
      isInvalidated = false;
    });

    const staleEnsureSpatial = manager.ensureSpatial();
    await spatialStarted.promise;

    expect(await manager.recoverDb()).toBe(true);
    expect(spatialAvailability.getSnapshot()).toBe("loading");

    releaseSpatial.resolve();
    expect(await staleEnsureSpatial).toBe(true);
    expect(spatialAvailability.getSnapshot()).toBe("available");

    queryMock.mockClear();
    expect(await manager.ensureSpatial()).toBe(true);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("waits behind an in-flight recovery probe, loads spatial once after reset, and settles availability", async () => {
    const { manager, spatialAvailability } = await _makeManager();
    await manager.getDb();

    const probeStarted = createDeferred();
    const releaseProbe = createDeferred();
    let isInvalidated = true;
    queryMock.mockImplementation(async (sql: string) => {
      if (isInvalidated && sql === "SELECT 1") {
        probeStarted.resolve();
        await releaseProbe.promise;
        throw new Error("FATAL Error: database has been invalidated");
      }
      if (isInvalidated && sql === "LOAD spatial;") {
        throw new Error("FATAL Error: database has been invalidated");
      }
    });
    resetMock.mockImplementation(async () => {
      isInvalidated = false;
    });

    const recovering = manager.recoverDb();
    await probeStarted.promise;

    queryMock.mockClear();
    const racingEnsureSpatial = manager.ensureSpatial();
    await Promise.resolve();
    await Promise.resolve();
    expect(queryMock).not.toHaveBeenCalledWith("LOAD spatial;");

    releaseProbe.resolve();
    expect(await recovering).toBe(true);
    expect(await racingEnsureSpatial).toBe(true);
    expect(spatialAvailability.getSnapshot()).toBe("available");

    const spatialLoadCalls = queryMock.mock.calls.filter(([sql]) => {
      return sql === "LOAD spatial;";
    });
    expect(spatialLoadCalls).toHaveLength(1);

    queryMock.mockClear();
    expect(await manager.ensureSpatial()).toBe(true);
    expect(queryMock).not.toHaveBeenCalled();
  });
});
