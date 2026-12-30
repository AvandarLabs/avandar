import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  excludeNullsExceptInProps,
  isPlainObject,
  nullsToUndefinedDeep,
  pipe,
  snakeCaseKeysDeep,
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

function _keepCurrentChartQueries(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(_keepCurrentChartQueries);
  }
  if (!isPlainObject(node)) {
    return node;
  }
  const block = Object.fromEntries(
    Object.entries(node).map(([key, value]) => {
      return [key, _keepCurrentChartQueries(value)];
    }),
  );
  const { type, props } = block;
  if (type !== "DataViz" || !isPlainObject(props)) {
    return block;
  }
  const { nlQuery } = props;
  if (!isPlainObject(nlQuery)) {
    return block;
  }
  const currentQuery = { ...nlQuery, generations: [] };
  return { ...block, props: { ...props, nlQuery: currentQuery } };
}

/** A chart's settings keep only its current query. */
function _withCurrentChartQueries<
  Data extends DashboardModel["Insert"] | DashboardModel["Update"],
>(dashboard: Data): Data {
  return "config" in dashboard
    ? { ...dashboard, config: _keepCurrentChartQueries(dashboard.config) }
    : dashboard;
}

/** Validates dashboard data at the model boundary. */
export const DashboardParsers = makeParserRegistry<DashboardModel>().build({
  modelName: "Dashboard",
  DBReadSchema,
  fromDBReadToModelRead: pipe(
    camelCaseKeysDeep,
    nullsToUndefinedDeep,
    (obj): DashboardModel["Read"] => {
      return Model.make("Dashboard", {
        ...obj,
        id: obj.id as DashboardId,
        workspaceId: obj.workspaceId as Workspace.Id,
        ownerId: obj.ownerId as UserId,
        ownerProfileId: obj.ownerProfileId as UserProfileId,
      });
    },
  ),
  fromModelInsertToDBInsert: pipe(
    _withCurrentChartQueries<DashboardModel["Insert"]>,
    snakeCaseKeysDeep,
    undefinedsToNullsDeep,
    excludeNullsExceptInProps([
      "config",
      "description",
      "slug",
      "snapshot_revision",
      "snapshot_transition_kind",
      "snapshot_transition_prior_revision",
      "snapshot_transition_prior_visibility",
      "snapshot_transition_revision",
      "snapshot_transition_target_visibility",
    ]),
  ),
  fromModelUpdateToDBUpdate: pipe(
    _withCurrentChartQueries<DashboardModel["Update"]>,
    snakeCaseKeysDeep,
    undefinedsToNullsDeep,
    excludeNullsExceptInProps([
      "config",
      "description",
      "slug",
      "snapshot_revision",
      "snapshot_transition_kind",
      "snapshot_transition_prior_revision",
      "snapshot_transition_prior_visibility",
      "snapshot_transition_revision",
      "snapshot_transition_target_visibility",
    ]),
  ),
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
