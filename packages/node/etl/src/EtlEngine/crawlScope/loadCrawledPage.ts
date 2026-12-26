import { promiseMapSequential } from "@avandar/utils";
import { loadRelationsPage } from "@etl/EtlEngine/loadRelationsPage/loadRelationsPage";
import { selectPageConnections } from "@etl/EtlEngine/selectPageConnections/selectPageConnections";
import type {
  CrawledPageCounts,
  CrawlPagesArgs,
  CrawlProgress,
  LoadedPage,
} from "@etl/EtlEngine/crawlScope/crawlScope.types";
import type { EtlScope, Relation } from "@etl/EtlEngine/EtlEngine.types";
import type { LoadRelationsPageContext } from "@etl/EtlEngine/loadRelationsPage/loadRelationsPage";

/**
 * Throws when a relation's `sourceUpdatedAt` is later than its connection's
 * timestamp. The two should come from one source date, and a later relation
 * date would write a `date_of_last_update` beyond what the scope's
 * checkpoint has reached.
 */
function _assertRelationsNotNewer<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(options: {
  pagesArgs: CrawlPagesArgs<TDrive, TConnection, TScope>;
  connection: TConnection;
  relations: readonly Relation[];
}): void {
  const { config, driveKey } = options.pagesArgs;
  const getConnectionTimestamp = config.incremental?.getConnectionTimestamp;
  if (getConnectionTimestamp === undefined) {
    return;
  }
  const connectionTime = getConnectionTimestamp(options.connection);
  const newerUpdate = options.relations
    .map((relation) => {
      return relation.sourceUpdatedAt;
    })
    .find((updatedAt) => {
      return (
        updatedAt !== undefined &&
        updatedAt.getTime() > connectionTime.getTime()
      );
    });
  if (newerUpdate !== undefined) {
    throw new Error(
      `Drive ${driveKey} returned ${config.getConnectionId(options.connection)} with a relation updated at ${newerUpdate.toISOString()}, later than the connection's timestamp ${connectionTime.toISOString()}. A relation's sourceUpdatedAt must not be later than its connection's timestamp.`,
    );
  }
}

/** How many columns a relation declares, or will cast when converted. */
function _countRelationColumns(relation: Relation): number {
  return relation.kind === "api_resource"
    ? relation.columns.length
    : relation.csvColumns.length;
}

function _countPage({
  connections,
  relations,
}: {
  connections: readonly unknown[];
  relations: readonly Relation[];
}): CrawledPageCounts {
  return {
    connections: connections.length,
    relations: relations.length,
    columns: relations.reduce((sum, relation) => {
      return sum + _countRelationColumns(relation);
    }, 0),
  };
}

async function _transformConnections<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(
  args: CrawlPagesArgs<TDrive, TConnection, TScope> &
    Readonly<{ connections: readonly TConnection[] }>,
): Promise<Relation[]> {
  const { config } = args;
  const relationsByConnection = await promiseMapSequential(
    args.connections,
    async (connection) => {
      const relations = await config.transform({
        drive: args.drive,
        scope: args.scope,
        connection,
        pipelineRunId: args.pipelineRunId,
        metrics: args.metrics.pipelineMetrics,
      });
      _assertRelationsNotNewer({ pagesArgs: args, connection, relations });
      return relations;
    },
  );
  return relationsByConnection.flat();
}

function _buildLoadContext<TDrive, TConnection, TScope extends EtlScope>(
  args: CrawlPagesArgs<TDrive, TConnection, TScope>,
): LoadRelationsPageContext {
  return {
    pipelineName: args.config.name,
    pipelineRunId: args.pipelineRunId,
    service: args.config.service,
    driveKey: args.driveKey,
    driveId: args.driveId,
    scopeKey: args.scope.key,
    syncedAt: args.syncedAt,
    stores: args.stores,
    bucket: args.config.output.bucket,
    metrics: args.metrics,
    writeThrottle: args.writeThrottle,
    workspaceLoadability: args.config.workspaceLoadability,
  };
}

/**
 * Selects, transforms, and loads one page, and adds it to the crawl's
 * counts. The checkpoint is left where it was.
 */
export async function loadCrawledPage<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(
  args: CrawlPagesArgs<TDrive, TConnection, TScope> &
    Readonly<{ page: readonly TConnection[]; progress: CrawlProgress }>,
): Promise<LoadedPage> {
  const { config, progress } = args;
  const getConnectionTimestamp = config.incremental?.getConnectionTimestamp;
  const { connections, state } = selectPageConnections({
    page: args.page,
    driveKey: args.driveKey,
    window: args.window,
    state: progress.selection,
    getConnectionId: config.getConnectionId,
    getConnectionTimestamp,
  });
  const relations = await args.metrics.time("transformMs", () => {
    return _transformConnections({ ...args, connections });
  });
  const loaded = await loadRelationsPage({
    relations,
    context: _buildLoadContext(args),
  });
  const pageTimestamps =
    getConnectionTimestamp === undefined
      ? []
      : connections.map(getConnectionTimestamp);
  return {
    progress: {
      connectionsFetched: progress.connectionsFetched + connections.length,
      relationsWritten: progress.relationsWritten + loaded.written,
      relationsUnchanged: progress.relationsUnchanged + loaded.unchanged,
      newestTimestamp: pageTimestamps.at(-1) ?? progress.newestTimestamp,
      selection: state,
      checkpoint: progress.checkpoint,
    },
    pageTimestamps,
    pageCounts: _countPage({ connections, relations }),
  };
}
