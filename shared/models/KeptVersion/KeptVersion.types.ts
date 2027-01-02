import type { SupabaseCrudModelSpec } from "$/models/SupabaseCrudModelSpec.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Json } from "$/types/database.types.ts";
import type { Model } from "@avandar/models";
import type { UUID } from "@avandar/utils";
import type { SetOptional } from "type-fest";

/** Public type for kept version ID. */
export type KeptVersionId = UUID<"KeptVersion">;

type KeptVersionRead = Model.Base<
  "KeptVersion",
  {
    createdAt: string;
    /**
     * Names the deletion of the record. Undefined while the record exists. A
     * new record with the same ID is another record, so a version that names a
     * deletion does not belong to it.
     */
    deletionId: UUID | undefined;
    /**
     * The database name of the replaced field, or the part of a deleted record:
     * `$row` is the record itself, and `children:<table>:<part>` is an array of
     * records that were deleted with it. Parts of one table can have gaps,
     * because each person gets only the parts that they may read.
     */
    fieldName: string;
    id: KeptVersionId;
    /** The save that replaced the value. */
    operationId: UUID;
    /** Who last wrote the value. Undefined when nobody knows. */
    previousUserId: User.Id | undefined;
    replacingUserId: User.Id;
    /** Undefined until a person has looked at the version. */
    reviewedAt: string | undefined;
    /** The ID of the record that the value belongs to. */
    rowId: UUID;
    /** The database name of the table that the record belongs to. */
    tableId: string;
    /** The value as the database stored it. An empty field is `null`. */
    value: Json;
    /** Undefined for a record that belongs to a person, such as an account. */
    workspaceId: Workspace.Id | undefined;
  }
>;

/** Public type for kept version model. */
export type KeptVersionModel = SupabaseCrudModelSpec<
  {
    tableName: "sync_replaced_versions";
    modelName: "KeptVersion";
    modelPrimaryKeyType: KeptVersionId;
    modelTypes: {
      Read: KeptVersionRead;
      /**
       * Only the server keeps versions, while it saves a change. Nobody can
       * insert one. This shape exists for the CRUD spec.
       */
      Insert: SetOptional<
        Omit<KeptVersionRead, "__type">,
        | "createdAt"
        | "deletionId"
        | "id"
        | "previousUserId"
        | "reviewedAt"
        | "workspaceId"
      >;
      /**
       * A person can only say that they looked at a version. The server stores
       * its own time for the first review and keeps it afterwards.
       */
      Update: Partial<Pick<KeptVersionRead, "reviewedAt">>;
    };
  },
  { dbTablePrimaryKey: "id" }
>;
