import { PluginError } from "@avandar/plugin-sdk";
import { isDefined } from "@avandar/utils";
import { match } from "ts-pattern";
import { PluginDataSlotBindingClient } from "@/clients/plugins/PluginDataSlotBindingClient/PluginDataSlotBindingClient";
import { PluginInstallationClient } from "@/clients/plugins/PluginInstallationClient/PluginInstallationClient";
import { getDataSlotBindingStatus } from "@/lib/pluginDataSlots/getDataSlotBindingStatus/getDataSlotBindingStatus";
import { loadDataSlotSource } from "@/lib/pluginDataSlots/loadDataSlotSource/loadDataSlotSource";
import {
  makeDataSlotSqlFromBinding,
  QUERY_SLOT_MAX_ROWS,
} from "@/lib/pluginDataSlots/makeDataSlotSqlFromBinding/makeDataSlotSqlFromBinding";
import { runDataSlotQuery } from "@/lib/pluginDataSlots/runDataSlotQuery/runDataSlotQuery";
import { getPluginInstallStatusFromInstallation } from "@/lib/plugins/getPluginInstallStatusFromInstallation/getPluginInstallStatusFromInstallation";
import type { PluginDataSlotBinding } from "$/models/PluginDataSlotBinding/PluginDataSlotBinding";
import type {
  DataSlotSource,
  DataSlotSourceField,
} from "@/lib/pluginDataSlots/DataSlotSource.types";
import type { DataSlotBindingProblem } from "@/lib/pluginDataSlots/getDataSlotBindingStatus/getDataSlotBindingStatus";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
import type {
  DataSlotAttributeType,
  PluginDataSlot,
} from "@avandar/plugin-manifest/runtime";
import type {
  PluginColumnDataType,
  QuerySlotResult,
} from "@avandar/plugin-sdk";

/**
 * Single row returned by a plugin data-slot query, stored in the invocation
 * handle cache and returned to callers of `getSlotRows`.
 */
export type SlotRow = Readonly<Record<string, unknown>>;

type FieldsByAttributeKey = Readonly<
  Record<string, DataSlotSourceField | undefined>
>;

/**
 * The workspace view a command started in. Its host is gone once the drawer
 * host generation changes, and from then on the command may read nothing.
 */
export type InvocationHost = Readonly<{
  /** Throws `InvalidHandle` once the host is gone, and aborts `signal`. */
  assertFromCurrentHost: () => void;

  /** Aborts when the host is found gone. */
  signal: AbortSignal;

  /** Runs `run`, and aborts `signal` if the host goes while it runs. */
  runWhileHostLasts: <Result>(run: () => Promise<Result>) => Promise<Result>;
}>;

/**
 * The type of a slot column whose attribute is unmapped, which is the type
 * of the NULL `makeDataSlotSqlFromBinding` selects for it.
 */
const UNMAPPED_DATA_TYPE_BY_ATTRIBUTE_TYPE: Readonly<
  Record<DataSlotAttributeType, PluginColumnDataType>
> = {
  number: "double",
  date: "date",
  text: "varchar",
  boolean: "boolean",
  "geo.admin1": "varchar",
  "geo.admin2": "varchar",
};

/**
 * Error message thrown on `PluginError("PermissionDenied")` when the caller
 * lacks permission to read a data slot's bound dataset or case type.
 */
export const PERMISSION_DENIED_MESSAGE =
  "You cannot read the records this data slot is bound to.";

const PLUGIN_NOT_ACTIVE_MESSAGE =
  "This plugin is not available in this workspace right now.";

/** Looks up a declared data slot on `plugin` or throws `InvalidSlot`. */
export function getSlotFromPlugin(
  options: Readonly<{ plugin: ActivePlugin; slotId: string }>,
): PluginDataSlot {
  const { dataSlots } = options.plugin.manifestModule.manifest;
  const slot = Object.hasOwn(dataSlots, options.slotId)
    ? dataSlots[options.slotId]
    : undefined;
  if (slot === undefined) {
    throw new PluginError(
      "InvalidSlot",
      `The manifest declares no data slot "${options.slotId}".`,
    );
  }
  return slot;
}

async function _loadBoundSource(
  binding: Readonly<PluginDataSlotBinding.T> | undefined,
): Promise<DataSlotSource | undefined> {
  if (binding === undefined) {
    return undefined;
  }
  const source = await loadDataSlotSource(binding);
  const sourceId =
    binding.sourceType === "concept" ? binding.conceptId : binding.datasetId;
  if (source === undefined && sourceId !== undefined) {
    throw new PluginError("PermissionDenied", PERMISSION_DENIED_MESSAGE);
  }
  return source;
}

function _getTextFromProblem(problem: DataSlotBindingProblem): string {
  return match(problem)
    .with({ kind: "source_missing" }, () => {
      return "its case type or dataset no longer exists";
    })
    .with({ kind: "field_missing" }, ({ attributeKey }) => {
      return `"${attributeKey}" is bound to a field that no longer exists`;
    })
    .with({ kind: "type_mismatch" }, ({ attributeKey }) => {
      return `"${attributeKey}" is bound to a field whose type no longer fits`;
    })
    .with({ kind: "required_unmapped" }, ({ attributeKey }) => {
      return `"${attributeKey}" is required and has no field`;
    })
    .exhaustive();
}

/** Loads and validates a slot's bound source and mapped fields. */
export async function loadBoundSlotFields(
  options: Readonly<{
    plugin: ActivePlugin;
    slotId: string;
    slot: PluginDataSlot;
  }>,
): Promise<{
  source: DataSlotSource;
  fieldsByAttributeKey: FieldsByAttributeKey;
}> {
  const { plugin, slotId, slot } = options;
  const [binding] = await PluginDataSlotBindingClient.getAll({
    where: {
      installation_id: { eq: plugin.installation.id },
      slot_id: { eq: slotId },
    },
  });
  const source = await _loadBoundSource(binding);
  const status = getDataSlotBindingStatus({ slot, binding, source });
  if (status.kind === "broken") {
    const reasons = status.problems.map(_getTextFromProblem).join("; ");
    throw new PluginError(
      "SlotBroken",
      `The "${slotId}" data slot cannot be read: ${reasons}.`,
    );
  }
  if (status.kind === "unbound" || source === undefined) {
    throw new PluginError(
      "SlotNotBound",
      `No records are chosen for the "${slotId}" data slot yet.`,
    );
  }
  return { source, fieldsByAttributeKey: status.fieldsByAttributeKey };
}

type RunBoundSlotQueryOptions = {
  plugin: ActivePlugin;
  slot: PluginDataSlot;
  source: DataSlotSource;
  fieldsByAttributeKey: FieldsByAttributeKey;
  host: InvocationHost;
};

/** Runs the slot's compiled DuckDB query while `host` remains open. */
export async function runBoundSlotQuery(
  options: Readonly<RunBoundSlotQueryOptions>,
): Promise<SlotRow[]> {
  const { plugin, slot, source, fieldsByAttributeKey, host } = options;
  const boundFields = Object.values(fieldsByAttributeKey).filter(isDefined);
  const result = await host.runWhileHostLasts(async () => {
    return await runDataSlotQuery({
      workspaceId: plugin.installation.workspaceId,
      source,
      // With no field bound, the dataset loads every column.
      fields: boundFields.length > 0 ? boundFields : undefined,
      signal: host.signal,
      sql: makeDataSlotSqlFromBinding({
        slot,
        source,
        fieldsByAttributeKey,
        limit: QUERY_SLOT_MAX_ROWS + 1,
      }),
    });
  });
  return result.data;
}

/** Builds column metadata for a data slot query result. */
export function getColumnsFromSlot(
  options: Readonly<{
    slot: PluginDataSlot;
    fieldsByAttributeKey: FieldsByAttributeKey;
  }>,
): QuerySlotResult["columns"] {
  return Object.entries(options.slot.attributes).map(
    ([attributeKey, attribute]) => {
      return {
        name: attributeKey,
        dataType:
          options.fieldsByAttributeKey[attributeKey]?.dataType ??
          UNMAPPED_DATA_TYPE_BY_ATTRIBUTE_TYPE[attribute.type],
      };
    },
  );
}

/**
 * Rejects unless the plugin is still installed, enabled, and granted what its
 * manifest asks for.
 */
export async function assertPluginIsInstalled(
  plugin: ActivePlugin,
): Promise<void> {
  const installation = await PluginInstallationClient.getById({
    id: plugin.installation.id,
  });
  const status = getPluginInstallStatusFromInstallation({
    installation,
    manifestPermissions: plugin.manifestModule.manifest.permissions,
  });
  if (status !== "installed") {
    throw new PluginError("PermissionDenied", PLUGIN_NOT_ACTIVE_MESSAGE);
  }
}
