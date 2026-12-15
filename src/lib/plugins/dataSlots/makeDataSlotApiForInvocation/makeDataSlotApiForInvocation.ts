import { PluginError } from "@avandar/plugin-sdk";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { QUERY_SLOT_MAX_ROWS } from "@/lib/pluginDataSlots/makeDataSlotSqlFromBinding/makeDataSlotSqlFromBinding";
import { PluginDrawerStore } from "@/lib/plugins/PluginDrawerHost/PluginDrawerStore";
import {
  makeQueryHandleRegistry,
  MAX_LIVE_QUERY_HANDLES,
} from "@/lib/plugins/QueryHandleRegistry/QueryHandleRegistry";
import {
  assertPluginIsInstalled,
  getColumnsFromSlot,
  getSlotFromPlugin,
  loadBoundSlotFields,
  PERMISSION_DENIED_MESSAGE,
  runBoundSlotQuery,
} from "./dataSlotQueryHelpers";
import type { InvocationHost, SlotRow } from "./dataSlotQueryHelpers";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
import type { QueryHandle, QuerySlotResult } from "@avandar/plugin-sdk";

/**
 * The data slot part of the `avandar` object one command invocation
 * receives. `runPluginCommand` makes one per invocation and hands it to
 * `makePluginApi`, which exposes `querySlot` and `openDataSlotBinding` to
 * the command and lets `fetchRows` read the handles `querySlot` issued.
 */
export type DataSlotInvocationApi = Readonly<{
  querySlot: (slotId: string) => Promise<QuerySlotResult>;
  openDataSlotBinding: (slotId: string) => Promise<void>;

  /**
   * Rows of a handle querySlot issued in this invocation, else undefined.
   * Only the `MAX_LIVE_QUERY_HANDLES` newest handles keep their rows.
   */
  getSlotRows: (handle: QueryHandle) => readonly SlotRow[] | undefined;

  /** Whether querySlot issued the handle in this invocation, evicted or not. */
  wasSlotHandleIssued: (handle: QueryHandle) => boolean;
}>;

type InvocationOptions = {
  plugin: ActivePlugin;
  pluginName: string;
};

type SlotRowsStore = Readonly<{
  registry: ReturnType<typeof makeQueryHandleRegistry>;
  issuedHandles: Set<QueryHandle>;
}>;

// Generic on purpose. A host or DuckDB error can name a table, a workspace
// field, or a cell value, none of which the plugin was given.
const QUERY_FAILED_MESSAGE = "The data slot could not be read.";

const HOST_CLOSED_MESSAGE =
  "The workspace this command ran in is no longer open. Run the command again.";

function _makeHostFromCurrentGeneration(): InvocationHost {
  const hostGeneration = PluginDrawerStore.getGeneration();
  const abortController = new AbortController();
  const isFromCurrentHost = (): boolean => {
    return PluginDrawerStore.getGeneration() === hostGeneration;
  };
  return {
    signal: abortController.signal,
    assertFromCurrentHost: () => {
      if (!isFromCurrentHost()) {
        abortController.abort();
        throw new PluginError("InvalidHandle", HOST_CLOSED_MESSAGE);
      }
    },
    runWhileHostLasts: async (run) => {
      const stopListening = PluginDrawerStore.subscribe(() => {
        if (!isFromCurrentHost()) {
          abortController.abort();
        }
      });
      try {
        return await run();
      } finally {
        stopListening();
      }
    },
  };
}

type QuerySlotOptions = {
  plugin: ActivePlugin;
  slotId: string;
  host: InvocationHost;
  rowsStore: SlotRowsStore;
};

async function _querySlot(
  options: Readonly<QuerySlotOptions>,
): Promise<QuerySlotResult> {
  const { plugin, slotId, host, rowsStore } = options;
  host.assertFromCurrentHost();
  await assertPluginIsInstalled(plugin);
  const slot = getSlotFromPlugin({ plugin, slotId });
  const { source, fieldsByAttributeKey } = await loadBoundSlotFields({
    plugin,
    slotId,
    slot,
  });
  const rows = await runBoundSlotQuery({
    plugin,
    slot,
    source,
    fieldsByAttributeKey,
    host,
  });
  host.assertFromCurrentHost();
  const keptRows =
    rows.length > QUERY_SLOT_MAX_ROWS
      ? rows.slice(0, QUERY_SLOT_MAX_ROWS)
      : rows;
  const queryHandle = rowsStore.registry.getOrCreate(keptRows);
  rowsStore.issuedHandles.add(queryHandle);
  return {
    queryHandle,
    columns: getColumnsFromSlot({ slot, fieldsByAttributeKey }),
    rowCount: keptRows.length,
    isTruncated: rows.length > QUERY_SLOT_MAX_ROWS,
  };
}

/**
 * What a plugin may learn from a failed read. A `PluginError` is already
 * written for the plugin. A denied relation or case type is a permission
 * failure. Anything else is logged for the host and reported generically.
 */
function _getPluginErrorFromFailure(
  options: Readonly<{ error: unknown; host: InvocationHost }>,
): PluginError {
  const { error, host } = options;
  if (error instanceof PluginError) {
    return error;
  }
  try {
    host.assertFromCurrentHost();
  } catch (hostError) {
    return hostError as PluginError;
  }
  if (
    error instanceof WorkspaceRelationsDeniedError ||
    error instanceof ConceptRelationDeniedError
  ) {
    return new PluginError("PermissionDenied", PERMISSION_DENIED_MESSAGE);
  }
  console.error("A plugin's data slot could not be read.", error);
  return new PluginError("CommandFailed", QUERY_FAILED_MESSAGE);
}

async function _runWithoutLeaks<Result>(
  options: Readonly<{ host: InvocationHost; run: () => Promise<Result> }>,
): Promise<Result> {
  try {
    return await options.run();
  } catch (error) {
    throw _getPluginErrorFromFailure({ error, host: options.host });
  }
}

// The binding modal checks whether the user may bind slots, because it
// renders inside the router where the user's roles are readable.
async function _openDataSlotBinding(
  options: Readonly<
    InvocationOptions & { slotId: string; host: InvocationHost }
  >,
): Promise<void> {
  const { plugin, pluginName, slotId, host } = options;
  host.assertFromCurrentHost();
  await assertPluginIsInstalled(plugin);
  getSlotFromPlugin({ plugin, slotId });
  const { openDataSlotBindingModal } =
    await import("@/views/WorkspaceSettingsPage/WorkspacePluginsTab/DataSlotBinding/openDataSlotBindingModal");
  // The workspace can change while the modal code loads, and the modal must
  // not open in the next workspace with this one's installation.
  host.assertFromCurrentHost();
  await openDataSlotBindingModal({
    pluginName,
    manifestModule: plugin.manifestModule,
    installation: plugin.installation,
    slotId,
  });
}

function _makeSerialRunner(): <Result>(
  job: () => Promise<Result>,
) => Promise<Result> {
  let queue: Promise<unknown> = Promise.resolve();
  return (job) => {
    const result = queue.then(job);
    queue = result.catch(() => {
      return undefined;
    });
    return result;
  };
}

/**
 * Makes the data slot API of one command invocation: `querySlot` reads the
 * records an admin bound to a slot of the plugin, with the current user's
 * access, and `openDataSlotBinding` opens the slot's binding modal.
 *
 * `runPluginCommand` calls it once per invocation. It reaches the binding
 * client and the slot query, so import it only from the lazy command
 * runtime.
 */
export function makeDataSlotApiForInvocation(
  options: Readonly<InvocationOptions>,
): DataSlotInvocationApi {
  const host = _makeHostFromCurrentGeneration();
  const runSerially = _makeSerialRunner();
  const rowsStore: SlotRowsStore = {
    registry: makeQueryHandleRegistry({
      maxLiveHandles: MAX_LIVE_QUERY_HANDLES,
    }),
    issuedHandles: new Set(),
  };
  return {
    // `async` turns a thrown `PluginError` into a rejected promise, which is
    // how a plugin receives it.
    querySlot: async (slotId) => {
      return runSerially(() => {
        return _runWithoutLeaks({
          host,
          run: () => {
            return _querySlot({
              plugin: options.plugin,
              slotId,
              host,
              rowsStore,
            });
          },
        });
      });
    },
    openDataSlotBinding: async (slotId) => {
      return _runWithoutLeaks({
        host,
        run: () => {
          return _openDataSlotBinding({ ...options, slotId, host });
        },
      });
    },
    getSlotRows: (handle) => {
      return rowsStore.registry.getRows(handle);
    },
    wasSlotHandleIssued: (handle) => {
      return rowsStore.issuedHandles.has(handle);
    },
  };
}
