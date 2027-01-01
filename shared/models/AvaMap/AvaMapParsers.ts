import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  excludeNullsExceptInProps,
  nullsToUndefinedDeep,
  snakeCaseKeysDeep,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import { supabaseJSONSchema as supabaseJsonSchema } from "$/lib/zodHelpers.ts";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema.ts";
import type { AvaMapId, AvaMapModel } from "$/models/AvaMap/AvaMap.types.ts";
import type { User } from "$/models/User/User.ts";
import type { UserProfile } from "$/models/User/UserProfile.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Json } from "$/types/database.types.ts";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  config: supabaseJsonSchema,
  created_at: z.iso.datetime({ offset: true }),
  description: z.string().nullable(),
  id: z.uuid(),
  is_public: z.boolean(),
  is_restricted: z.boolean(),
  name: z.string(),
  owner_id: z.uuid(),
  owner_profile_id: z.uuid(),
  slug: z.string().nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

type ConfigField = "config" | "storedConfig";
type ModelReadWithoutConfig = Omit<AvaMapModel["Read"], ConfigField>;
type DBInsertWithoutConfig = Omit<AvaMapModel["DBInsert"], "config">;
type DBUpdateWithoutConfig = Omit<AvaMapModel["DBUpdate"], "config">;

function _camelCaseMapReadRow(
  row: Omit<AvaMapModel["DBRead"], "config">,
): ModelReadWithoutConfig {
  const camelCaseRow = camelCaseKeysDeep(row) as ModelReadWithoutConfig;
  return nullsToUndefinedDeep(camelCaseRow) as ModelReadWithoutConfig;
}

function _snakeCaseMapInsertRow(
  row: Omit<AvaMapModel["Insert"], ConfigField>,
): DBInsertWithoutConfig {
  const snakeCaseRow = snakeCaseKeysDeep(row) as DBInsertWithoutConfig;
  const nullableRow = undefinedsToNullsDeep(snakeCaseRow);
  return excludeNullsExceptInProps(["description", "slug"])(
    nullableRow,
  ) as DBInsertWithoutConfig;
}

function _snakeCaseMapUpdateRow(
  row: Omit<AvaMapModel["Update"], ConfigField>,
): DBUpdateWithoutConfig {
  const snakeCaseRow = snakeCaseKeysDeep(row) as DBUpdateWithoutConfig;
  const nullableRow = undefinedsToNullsDeep(snakeCaseRow);
  return excludeNullsExceptInProps(["description", "slug"])(
    nullableRow,
  ) as DBUpdateWithoutConfig;
}

/**
 * Serializes the config of a map. An unedited config is returned exactly as it
 * was stored, even if an older version of the app stored it. The data store
 * compares it with its own copy, and an upgraded one would look like an edit.
 */
function _serializeConfig({
  config,
  storedConfig,
}: Readonly<{
  config: AvaMapModel["Read"]["config"];
  storedConfig: Json | undefined;
}>): Json {
  const json = AvaMapConfigSchema.toJson(config);
  if (storedConfig === undefined) {
    return json;
  }
  const uneditedJson = AvaMapConfigSchema.toJson(
    AvaMapConfigSchema.fromJson(storedConfig),
  );
  // Both went through the same schema, so equal configs have equal text.
  return JSON.stringify(json) === JSON.stringify(uneditedJson)
    ? storedConfig
    : json;
}

/**
 * Parses `public.maps` rows and map configuration JSON.
 *
 * Config stays outside the deep key transforms because they rename
 * `config.__type` and map-owned keys such as `geoBinding` and `columnIds`.
 */
export const AvaMapParsers = makeParserRegistry<AvaMapModel>().build({
  modelName: "AvaMap",
  DBReadSchema,
  fromDBReadToModelRead: (databaseReadRow): AvaMapModel["Read"] => {
    const { config, ...row } = databaseReadRow;
    const modelRow = _camelCaseMapReadRow(row);

    return Model.make("AvaMap", {
      ...modelRow,
      id: modelRow.id as AvaMapId,
      workspaceId: modelRow.workspaceId as Workspace.Id,
      ownerId: modelRow.ownerId as User.Id,
      ownerProfileId: modelRow.ownerProfileId as UserProfile.Id,
      config: AvaMapConfigSchema.fromJson(config),
      storedConfig: config,
    });
  },
  fromModelInsertToDBInsert: (model) => {
    const { config, storedConfig: _storedConfig, ...row } = model;
    const dbRow = _snakeCaseMapInsertRow(row);

    return {
      ...dbRow,
      config: AvaMapConfigSchema.toJson(config),
    };
  },
  fromModelUpdateToDBUpdate: (model) => {
    const { config, storedConfig, ...row } = model;
    const dbRow = _snakeCaseMapUpdateRow(row);

    return {
      ...dbRow,
      ...(config === undefined
        ? {}
        : { config: _serializeConfig({ config, storedConfig }) }),
    };
  },
});

/** Keeps the database schema and CRUD row types aligned. */
type CrudTypes = AvaMapModel;
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore Type tests - this variable is intentionally not used
type ZodConsistencyTests = [
  Expect<
    ZodSchemaEqualsTypes<
      typeof DBReadSchema,
      { input: CrudTypes["DBRead"]; output: CrudTypes["DBRead"] }
    >
  >,
];
