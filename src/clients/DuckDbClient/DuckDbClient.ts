import {
  createDuckDbLoadMethods,
  createDuckDbParquetMethods,
  createDuckDbQueryMethods,
  createDuckDbTableMethods,
} from "@/clients/DuckDbClient/duckDbClientMethods";
import { createDuckDbSpatialAvailabilityStore } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import { makeDuckDbConnectionManager } from "@/clients/DuckDbClient/makeDuckDbConnectionManager";
import { Logger } from "@/utils/Logger";
import type {
  DuckDbClientInstance,
  DuckDbLifecycleMethods,
} from "@/clients/DuckDbClient/duckDbClientMethods";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbSpatialAvailabilityStore } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type { DuckDbConnectionManager } from "@/clients/DuckDbClient/makeDuckDbConnectionManager";
import type { ILogger } from "@avandar/logger";

export type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";
export type { DuckDbLoadXlsxOptions } from "@/clients/DuckDbClient/DuckDbXlsxLoad";
export type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient.types";

const duckDbLogger: ILogger = Logger.appendName("DuckDbClient");

function _createLifecycleMethods(
  options: Readonly<{
    connections: DuckDbConnectionManager;
    spatialAvailability: DuckDbSpatialAvailabilityStore;
  }>,
): DuckDbLifecycleMethods {
  const { connections, spatialAvailability } = options;

  return {
    initialize: async () => {
      await connections.getDb();
    },
    ensureSpatial: async () => {
      return connections.ensureSpatial();
    },
    ensureExcel: async () => {
      return connections.ensureExcel();
    },
    getSpatialAvailability: () => {
      return spatialAvailability.getSnapshot();
    },
    subscribeSpatialAvailability: (listener) => {
      return spatialAvailability.subscribe(listener);
    },
    withConnection: async (callback) => {
      const conn = await connections.connect();
      try {
        return await callback(conn);
      } finally {
        await connections.closeConnection(conn);
      }
    },
  };
}

/**
 * Builds the operation bundle that extracted units call back into. It is
 * rebuilt per call so a test double installed on this instance is used
 * rather than a method bound at construction time.
 */
function _createGetOperations(
  options: Readonly<{
    connections: DuckDbConnectionManager;
    getClient: () => DuckDbClientInstance;
    logger: ILogger;
  }>,
): () => DuckDbClientOperations {
  return () => {
    const client = options.getClient();
    return {
      closeConnection: options.connections.closeConnection,
      connect: options.connections.connect,
      ensureExcel: options.connections.ensureExcel,
      dropTableViewAndFile: client.dropTableViewAndFile,
      exportTableAsParquet: client.exportTableAsParquet,
      getDb: options.connections.getDb,
      getTableRowCount: client.getTableRowCount,
      getTableSchema: client.getTableSchema,
      loadParquet: client.loadParquet,
      logger: options.logger,
      recoverDb: options.connections.recoverDb,
      runRawQuery: client.runRawQuery,
      runStructuredQuery: client.runStructuredQuery,
    };
  };
}

function _createDuckDbClient(): DuckDbClientInstance {
  const spatialAvailability = createDuckDbSpatialAvailabilityStore();
  const connections = makeDuckDbConnectionManager({
    logger: duckDbLogger,
    spatialAvailability,
  });

  const getClient = (): DuckDbClientInstance => {
    return client;
  };
  const getOperations = _createGetOperations({
    connections,
    getClient,
    logger: duckDbLogger,
  });

  const client: DuckDbClientInstance = {
    ..._createLifecycleMethods({ connections, spatialAvailability }),
    ...createDuckDbTableMethods({ getClient, getOperations }),
    ...createDuckDbLoadMethods(getOperations),
    ...createDuckDbParquetMethods(getOperations),
    ...createDuckDbQueryMethods(getOperations),
  };

  return client;
}

/** Shared browser DuckDB client instance. */
export const DuckDbClient: DuckDbClientInstance = _createDuckDbClient();
