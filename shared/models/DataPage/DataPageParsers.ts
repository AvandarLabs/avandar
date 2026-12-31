import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  excludeNullsExceptInProps,
  nullsToUndefinedDeep,
  pipe,
  snakeCaseKeysDeep,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import { supabaseJSONSchema } from "$/lib/zodHelpers.ts";
import {
  DATA_PAGE_SNAPSHOT_TRANSITION_KINDS,
  DATA_PAGE_VISIBILITIES,
} from "$/models/DataPage/DataPage.constants.ts";
import type {
  DataPageId,
  DataPageModel,
} from "$/models/DataPage/DataPage.types.ts";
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
  visibility: z.enum(DATA_PAGE_VISIBILITIES),
  is_restricted: z.boolean(),
  name: z.string(),
  owner_id: z.uuid(),
  owner_profile_id: z.uuid(),
  slug: z.string().nullable(),
  snapshot_revision: z.uuid().nullable(),
  snapshot_transition_kind: z
    .enum(DATA_PAGE_SNAPSHOT_TRANSITION_KINDS)
    .nullable(),
  snapshot_transition_prior_revision: z.uuid().nullable(),
  snapshot_transition_prior_visibility: z
    .enum(DATA_PAGE_VISIBILITIES)
    .nullable(),
  snapshot_transition_revision: z.uuid().nullable(),
  snapshot_transition_target_visibility: z
    .enum(DATA_PAGE_VISIBILITIES)
    .nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

/** Validates data page data at the model boundary. */
export const DataPageParsers = makeParserRegistry<DataPageModel>().build({
  modelName: "DataPage",
  DBReadSchema,
  fromDBReadToModelRead: pipe(
    camelCaseKeysDeep,
    nullsToUndefinedDeep,
    (obj): DataPageModel["Read"] => {
      return Model.make("DataPage", {
        ...obj,
        id: obj.id as DataPageId,
        workspaceId: obj.workspaceId as Workspace.Id,
        ownerId: obj.ownerId as UserId,
        ownerProfileId: obj.ownerProfileId as UserProfileId,
      });
    },
  ),
  fromModelInsertToDBInsert: pipe(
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
type CrudTypes = DataPageModel;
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
