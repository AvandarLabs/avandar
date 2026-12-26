import { createServiceClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { objectKeys } from "@avandar/utils";
import { createServerApiClient } from "$/ServerApiClient";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ServerApiClient } from "$/ServerApiClient";
import type { ServiceClient } from "@avandar/clients";
import type { WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";

/**
 * A workspace's address lookups for the current UTC month: what its plan
 * allows, what it has used, and what is left, never below zero.
 */
export type GeocodingAllowance = {
  monthlyAllowance: number;
  usedThisMonth: number;
  remaining: number;
};

type GeocodingAllowanceRow = {
  monthly_allowance: number;
  used_this_month: number;
  remaining: number;
};

type GeocodingAllowanceQueries = {
  get: (
    params: Readonly<{ workspaceId: Workspace.Id }>,
  ) => Promise<GeocodingAllowance>;
};

type IGeocodingAllowanceClient = ServiceClient & GeocodingAllowanceQueries;

/**
 * Builds the allowance client. Tests pass `getServerApi`; the app uses
 * `GeocodingAllowanceClient`.
 *
 * @param options.getServerApi Builds the platform-aware server API client.
 *   Called on every read, never at module load, so the desktop shell's
 *   client is used once the page knows it runs on desktop.
 */
export function createGeocodingAllowanceClient(
  options?: Readonly<{
    getServerApi?: () => ServerApiClient;
  }>,
): WithLogger<
  WithQueryHooks<
    IGeocodingAllowanceClient,
    keyof GeocodingAllowanceQueries,
    never
  >
> {
  const { getServerApi = createServerApiClient } = options ?? {};
  const baseClient = createServiceClient("GeocodingAllowanceClient");

  return withLogger(baseClient, (clientLogger) => {
    const queries: GeocodingAllowanceQueries = {
      get: async ({ workspaceId }) => {
        const logger = clientLogger.appendName("get");
        logger.log("Reading the lookup allowance", { workspaceId });
        const rows = await getServerApi().rpc<GeocodingAllowanceRow[]>(
          "rpc_workspaces__get_geocoding_allowance",
          { p_workspace_id: workspaceId },
        );
        const row = rows[0];
        if (!row) {
          throw new Error(
            "rpc_workspaces__get_geocoding_allowance returned no row",
          );
        }
        return {
          monthlyAllowance: row.monthly_allowance,
          usedThisMonth: row.used_this_month,
          remaining: row.remaining,
        };
      },
    };
    return withQueryHooks(
      { ...baseClient, ...queries },
      { queryFns: objectKeys(queries) },
    );
  });
}

/** Reads a workspace's address lookup allowance for the current month. */
export const GeocodingAllowanceClient = createGeocodingAllowanceClient();
