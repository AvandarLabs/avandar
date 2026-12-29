import { ZodError } from "zod";
import { AvaMapParsers } from "$/models/AvaMap/AvaMapParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import { MapSaveConflictError } from "./MapSaveConflictError";
import { MapSavePermissionError } from "./MapSavePermissionError";
import { MapSaveValidationError } from "./MapSaveValidationError";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";

type MapSaveParams = {
  mapId: AvaMap.Id;
  name: string;
  mapConfig: AvaMapConfig.T;
  expectedUpdatedAt: string;
};

function _isNoRowsError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "PGRST116"
  );
}

/** Serializes a map save, reporting a schema rejection before any request. */
function _makeMapSaveUpdate(
  params: MapSaveParams,
): ReturnType<typeof AvaMapParsers.fromModelUpdateToDBUpdate> {
  try {
    return AvaMapParsers.fromModelUpdateToDBUpdate({
      name: params.name,
      config: params.mapConfig,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      throw new MapSaveValidationError(params.mapId, error);
    }
    throw error;
  }
}

/** Persists AvaMap rows and their JSON-backed configuration. */
export const AvaMapClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "AvaMap",
    tableName: "maps",
    dbTablePrimaryKey: "id",
    parsers: AvaMapParsers,
    queries: (config) => {
      return {
        /**
         * The map's secret displacement salt, or undefined when the caller
         * cannot edit the map. The salt lives in its own table that only map
         * editors can read, so a viewer can never undo a published map's
         * displacement. Creates the salt for a map that predates salts.
         */
        getJitterSalt: async (params: {
          mapId: AvaMap.Id;
        }): Promise<string | undefined> => {
          const { data } = await config.dbClient
            .rpc("rpc_maps__get_or_create_jitter_salt", {
              p_map_id: params.mapId,
            })
            .throwOnError();
          return data ?? undefined;
        },
      };
    },
    mutations: (config) => {
      /**
       * An update that matched no row targeted either a revision the map has
       * moved past or a map the caller may not update. Re-reading the
       * revision tells the two apart.
       */
      const makeNoRowsSaveError = async (
        params: MapSaveParams,
      ): Promise<Error> => {
        const { data } = await config.dbClient
          .from("maps")
          .select("id")
          .eq("id", params.mapId)
          .neq("updated_at", params.expectedUpdatedAt)
          .maybeSingle()
          .throwOnError();
        return data
          ? new MapSaveConflictError(params.mapId)
          : new MapSavePermissionError(params.mapId);
      };
      return {
        /** Persists a map's name and normalized JSON configuration. */
        saveMapConfig: async (
          params: Readonly<MapSaveParams>,
        ): Promise<AvaMap.T> => {
          const dbUpdate = _makeMapSaveUpdate(params);
          try {
            const { data } = await config.dbClient
              .from("maps")
              .update(dbUpdate)
              .eq("id", params.mapId)
              .eq("updated_at", params.expectedUpdatedAt)
              .select("*")
              .single()
              .throwOnError();

            return config.parsers.fromDBReadToModelRead(data);
          } catch (error) {
            if (_isNoRowsError(error)) {
              throw await makeNoRowsSaveError(params);
            }
            throw error;
          }
        },
      };
    },
  }),
  {
    queryFns: ["getJitterSalt"],
    mutationFns: ["saveMapConfig", "insert", "update", "delete"],
  },
);
