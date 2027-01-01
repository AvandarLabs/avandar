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
import { DataPageTypes } from "$/models/DataPage/DataPageType/DataPageType.ts";
import type {
  DataPageId,
  DataPageModel,
} from "$/models/DataPage/DataPage.types.ts";
import type { UserId } from "$/models/User/User.types.ts";
import type { UserProfileId } from "$/models/User/UserProfile.types.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { ModelCrudParserRegistry } from "@avandar/clients";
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
  page_type: z.enum(DataPageTypes),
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

// The stored row schema matches the generated database type. Normalize
// missing values before validating a row against that schema.
const LegacyPageTypeSchema = DBReadSchema.shape.page_type.default("dashboard");

function _parseJsonOrText(value: string): DataPageModel["DBRead"]["config"] {
  try {
    return JSON.parse(value) as DataPageModel["DBRead"]["config"];
  } catch {
    return value;
  }
}

/** Normalizes SQLite values and fills in a missing page type. */
function _normalizeStoredRow(
  row: Readonly<DataPageModel["DBRead"]>,
): DataPageModel["DBRead"] {
  if (typeof row !== "object" || row === null || Array.isArray(row)) {
    return row;
  }
  const {
    is_public: isPublic,
    is_restricted: isRestricted,
    config,
  } = row as Record<string, unknown>;
  const isDesktopRow =
    typeof isPublic === "number" || typeof isRestricted === "number";
  if (!isDesktopRow && row.page_type !== undefined) {
    return row;
  }
  return {
    ...row,
    ...(row.page_type === undefined
      ? { page_type: LegacyPageTypeSchema.parse(undefined) }
      : {}),
    ...(typeof isPublic === "number" ? { is_public: isPublic === 1 } : {}),
    ...(typeof isRestricted === "number"
      ? { is_restricted: isRestricted === 1 }
      : {}),
    ...(isDesktopRow && typeof config === "string"
      ? { config: _parseJsonOrText(config) }
      : {}),
  };
}

const baseParsers = makeParserRegistry<DataPageModel>().build({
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

/**
 * Validates data pages when reading or writing model rows, such as loading a
 * page from Supabase or the desktop's SQLite copy. Rows with numeric booleans
 * have their SQLite booleans and JSON text decoded before validation. Web rows
 * keep their already-decoded JSON values, including strings, unchanged.
 * A row without a page type reads as a dashboard.
 */
export const DataPageParsers = {
  ...baseParsers,
  /** Reads a page from either a Supabase row or the desktop SQLite copy. */
  fromDBReadToModelRead: (databaseReadRow) => {
    return baseParsers.fromDBReadToModelRead(
      _normalizeStoredRow(databaseReadRow),
    );
  },
} satisfies ModelCrudParserRegistry<DataPageModel>;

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
