import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  camelCaseKeysIfReversible,
  excludeNullsExceptIn,
  nullsToUndefinedDeep,
  snakeCaseKeysDeep,
  snakeCaseKeysIfReversible,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import { supabaseJSONSchema } from "$/lib/zodHelpers.ts";
import {
  DASHBOARD_SNAPSHOT_TRANSITION_KINDS,
  DASHBOARD_VISIBILITIES,
} from "$/models/Dashboard/Dashboard.constants.ts";
import type {
  DashboardId,
  DashboardModel,
} from "$/models/Dashboard/Dashboard.types.ts";
import type { UserId } from "$/models/User/User.types.ts";
import type { UserProfileId } from "$/models/User/UserProfile.types.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Json } from "$/types/database.types.ts";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  config: supabaseJSONSchema,
  created_at: z.iso.datetime({ offset: true }),
  description: z.string().nullable(),
  id: z.uuid(),
  is_public: z.boolean(),
  visibility: z.enum(DASHBOARD_VISIBILITIES),
  is_restricted: z.boolean(),
  name: z.string(),
  owner_id: z.uuid(),
  owner_profile_id: z.uuid(),
  slug: z.string().nullable(),
  snapshot_revision: z.uuid().nullable(),
  snapshot_transition_kind: z
    .enum(DASHBOARD_SNAPSHOT_TRANSITION_KINDS)
    .nullable(),
  snapshot_transition_prior_revision: z.uuid().nullable(),
  snapshot_transition_prior_visibility: z
    .enum(DASHBOARD_VISIBILITIES)
    .nullable(),
  snapshot_transition_revision: z.uuid().nullable(),
  snapshot_transition_target_visibility: z
    .enum(DASHBOARD_VISIBILITIES)
    .nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

/** The columns that can be empty. Any other empty column is left out. */
const NULLABLE_COLUMNS = [
  "description",
  "slug",
  "snapshot_revision",
  "snapshot_transition_kind",
  "snapshot_transition_prior_revision",
  "snapshot_transition_prior_visibility",
  "snapshot_transition_revision",
  "snapshot_transition_target_visibility",
] as const;

/**
 * Converts the page of a dashboard for the database, apart from its columns:
 * the page holds names that people choose, such as the columns of their data.
 */
function _serializeConfig(config: DashboardModel["Read"]["config"]): Json {
  return undefinedsToNullsDeep(snakeCaseKeysIfReversible(config));
}

/** Validates dashboard data at the model boundary. */
export const DashboardParsers = makeParserRegistry<DashboardModel>().build({
  modelName: "Dashboard",
  DBReadSchema,
  fromDBReadToModelRead: (row): DashboardModel["Read"] => {
    const { config, ...columns } = row;
    const modelColumns = nullsToUndefinedDeep(camelCaseKeysDeep(columns));
    return Model.make("Dashboard", {
      ...modelColumns,
      config: nullsToUndefinedDeep(camelCaseKeysIfReversible(config)),
      id: modelColumns.id as DashboardId,
      workspaceId: modelColumns.workspaceId as Workspace.Id,
      ownerId: modelColumns.ownerId as UserId,
      ownerProfileId: modelColumns.ownerProfileId as UserProfileId,
    });
  },
  fromModelInsertToDBInsert: (model) => {
    const { config, ...columns } = model;
    return {
      ...excludeNullsExceptIn(
        undefinedsToNullsDeep(snakeCaseKeysDeep(columns)),
        NULLABLE_COLUMNS,
      ),
      config: _serializeConfig(config),
    };
  },
  fromModelUpdateToDBUpdate: (model) => {
    const { config, ...columns } = model;
    return {
      ...excludeNullsExceptIn(
        undefinedsToNullsDeep(snakeCaseKeysDeep(columns)),
        NULLABLE_COLUMNS,
      ),
      ...("config" in model ? { config: _serializeConfig(config) } : {}),
    };
  },
});

/** Do not remove these tests! */
type CrudTypes = DashboardModel;
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore Type tests - this variable is intentionally not used
type ZodConsistencyTests = [
  // Check that the DBReadSchema is consistent with the DBRead type.
  Expect<
    ZodSchemaEqualsTypes<
      typeof DBReadSchema,
      { input: CrudTypes["DBRead"]; output: CrudTypes["DBRead"] }
    >
  >,
];
