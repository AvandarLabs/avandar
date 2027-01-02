import type {
  DATA_PAGE_SNAPSHOT_TRANSITION_KINDS,
  DATA_PAGE_VISIBILITIES,
} from "$/models/DataPage/DataPage.constants.ts";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType.ts";
import type { SupabaseCrudModelSpec } from "$/models/SupabaseCrudModelSpec.ts";
import type { UserId } from "$/models/User/User.types.ts";
import type { UserProfileId } from "$/models/User/UserProfile.types.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Json } from "$/types/database.types.ts";
import type { Model } from "@avandar/models";
import type { SwapDeep, UUID } from "@avandar/utils";
import type { SetOptional } from "type-fest";

type ModelType = "DataPage";

/** Public type for data page ID. */
export type DataPageId = UUID<ModelType>;

/**
 * Publication state of a data page. Mirrors the `data_page_visibility` enum in
 * `supabase/schemas/00.enum.data_page_visibility.sql`.
 */
export type DataPageVisibility = (typeof DATA_PAGE_VISIBILITIES)[number];

/** Durable operation used to publish, abort, revoke, or delete snapshots. */
export type DataPageSnapshotTransitionKind =
  (typeof DATA_PAGE_SNAPSHOT_TRANSITION_KINDS)[number];

/** Public type for data page read. */
export type DataPageRead = Model.Base<
  ModelType,
  {
    /** The data page's full config as a JSON blob. */
    config: SwapDeep<Json, null, undefined>;

    /** Timestamp of when the Data page was created. */
    createdAt: string;

    /** The data page's description. */
    description: string | undefined;

    /** The data page's unique identifier. */
    id: DataPageId;

    /**
     * Whether the data page is public. Derived in Postgres from `visibility`,
     * so it is read-only: it appears on `Read` and on neither `Insert` nor
     * `Update`.
     */
    isPublic: boolean;

    /** Publication state. Write this, not `isPublic`. */
    visibility: DataPageVisibility;

    /** Restricted unless caller has explicit grants (RBAC). */
    isRestricted: boolean;

    /** The data page's name. */
    name: string;

    /** The data page's owner id. */
    ownerId: UserId;

    /** The data page's owner profile id. */
    ownerProfileId: UserProfileId;

    /** The starting format of the page. */
    pageType: DataPageType;

    /** The data page's slug. */
    slug: string | undefined;

    /** UUID of the complete snapshot generation readers may access. */
    snapshotRevision?: string;

    /** Durable mutually-exclusive snapshot transition kind. */
    snapshotTransitionKind?: DataPageSnapshotTransitionKind;

    /** Prior committed revision retained while a transition is active. */
    snapshotTransitionPriorRevision?: string;

    /** Prior audience retained while a transition is active. */
    snapshotTransitionPriorVisibility?: DataPageVisibility;

    /** Durable transition token and publish staging revision. */
    snapshotTransitionRevision?: string;

    /** Audience a durable publish transition will commit. */
    snapshotTransitionTargetVisibility?: DataPageVisibility;

    /** Timestamp of when the Data page was last updated. */
    updatedAt: string;

    /** Workspace id the Data page belongs to. */
    workspaceId: Workspace.Id;
  }
>;

/** CRUD type definitions for the Data page model. */
export type DataPageModel = SupabaseCrudModelSpec<
  {
    tableName: "data_pages";
    modelName: "DataPage";
    modelPrimaryKeyType: DataPageId;
    modelTypes: {
      Read: DataPageRead;
      Insert: SetOptional<
        Omit<DataPageRead, "isPublic">,
        | "createdAt"
        | "id"
        | "isRestricted"
        | "pageType"
        | "snapshotRevision"
        | "snapshotTransitionKind"
        | "snapshotTransitionPriorRevision"
        | "snapshotTransitionPriorVisibility"
        | "snapshotTransitionRevision"
        | "snapshotTransitionTargetVisibility"
        | "updatedAt"
        | "visibility"
      >;
      Update: Partial<Omit<DataPageRead, "isPublic">>;
    };
  },
  {
    dbTablePrimaryKey: "id";
  }
>;
