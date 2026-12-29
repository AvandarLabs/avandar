import { createSupabaseCheckpointStore } from "@etl/stores/SupabaseCheckpointStore/createSupabaseCheckpointStore";
import { createSupabaseDrivesStore } from "@etl/stores/SupabaseDrivesStore/createSupabaseDrivesStore";
import { createSupabaseExecutionStore } from "@etl/stores/SupabaseExecutionStore/createSupabaseExecutionStore";
import { createSupabaseListingsStore } from "@etl/stores/SupabaseListingsStore/createSupabaseListingsStore";
import { createSupabaseObjectStore } from "@etl/stores/SupabaseObjectStore/createSupabaseObjectStore";
import { createClient } from "@supabase/supabase-js";
import type {
  EtlDestination,
  EtlEngineConfig,
  EtlOutput,
  EtlScope,
  EtlStores,
} from "@etl/EtlEngine/EtlEngine.types";
import type { SupabaseClient } from "@supabase/supabase-js";

function _createOptionalSupabaseStores({
  client,
  output,
}: {
  client: SupabaseClient;
  output: EtlOutput;
}): Omit<EtlStores, "listings"> {
  return {
    objects:
      output.bucket === undefined
        ? undefined
        : createSupabaseObjectStore({ client, bucket: output.bucket }),
    checkpoints:
      output.checkpointsTable === undefined
        ? undefined
        : createSupabaseCheckpointStore({
            client,
            checkpointsTable: output.checkpointsTable,
          }),
    executions:
      output.executionFunctions === undefined
        ? undefined
        : createSupabaseExecutionStore({
            client,
            functions: output.executionFunctions,
          }),
    drives:
      output.drivesTable === undefined
        ? undefined
        : createSupabaseDrivesStore({
            client,
            drivesTable: output.drivesTable,
          }),
  };
}

function _createSupabaseStores(destination: EtlDestination): EtlStores {
  const url = destination.supabase?.url;
  const serviceRoleKey = destination.supabase?.serviceRoleKey;
  if (!url) {
    throw new Error("EtlEngine needs supabase.url to load into Supabase.");
  }
  if (!serviceRoleKey) {
    throw new Error(
      "EtlEngine needs supabase.serviceRoleKey to load into Supabase.",
    );
  }
  const client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const { output } = destination;
  return {
    listings: createSupabaseListingsStore({
      client,
      listingsTable: output.listingsTable,
      upsertListingsFunction: output.upsertListingsFunction,
    }),
    ..._createOptionalSupabaseStores({ client, output }),
  };
}

/**
 * Returns the stores a run writes through: the config's own, or
 * Supabase-backed ones.
 *
 * @throws When the config has `incremental` and there is no checkpoint
 *   store to resume from.
 */
export function getEtlStores<TDrive, TConnection, TScope extends EtlScope>(
  config: EtlEngineConfig<TDrive, TConnection, TScope>,
): EtlStores {
  const stores = config.stores ?? _createSupabaseStores(config);
  if (config.incremental !== undefined && stores.checkpoints === undefined) {
    throw new Error(
      `The ${config.name} pipeline supports incremental runs, so EtlEngine needs somewhere to keep its checkpoints: set output.checkpointsTable, or stores.checkpoints in tests.`,
    );
  }
  return stores;
}
