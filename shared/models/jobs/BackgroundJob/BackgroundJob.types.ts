import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";
import type { SupabaseCrudModelSpec } from "$/models/SupabaseCrudModelSpec.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Enums, Json } from "$/types/database.types.ts";
import type { UUID } from "@avandar/utils";
import type { SetOptional } from "type-fest";

/** Public type for background job ID. */
export type BackgroundJobId = UUID<"BackgroundJob">;
/** What a background job does. */
export type BackgroundJobType = Enums<"background_jobs__type">;
/** Where a background job stands. */
export type BackgroundJobStatus = Enums<"background_jobs__status">;

/**
 * Counts a finished job wrote. Keys are stored as each job type's handler
 * writes them.
 */
export type BackgroundJobResult = { [key: string]: Json | undefined };

type BackgroundJobRead = {
  attemptCount: number;
  createdAt: string;
  /** The user who started the job. */
  createdBy: User.Id;
  /** Undefined for a job that works on no dataset. */
  datasetId: Dataset.Id | undefined;
  /** Set only on a failed job. */
  errorCode: string | undefined;
  finishedAt: string | undefined;
  heartbeatAt: string | undefined;
  id: BackgroundJobId;
  jobType: BackgroundJobType;
  progressCurrent: number;
  progressTotal: number;
  result: BackgroundJobResult | undefined;
  startedAt: string | undefined;
  status: BackgroundJobStatus;
  updatedAt: string;
  workspaceId: Workspace.Id;
};

/** Public type for background job model. */
export type BackgroundJobModel = SupabaseCrudModelSpec<
  {
    tableName: "background_jobs";
    modelName: "BackgroundJob";
    modelPrimaryKeyType: BackgroundJobId;
    modelTypes: {
      Read: BackgroundJobRead;
      /**
       * Jobs are created and changed only by database functions. These
       * shapes exist for the CRUD spec.
       */
      Insert: SetOptional<
        BackgroundJobRead,
        | "attemptCount"
        | "createdAt"
        | "datasetId"
        | "errorCode"
        | "finishedAt"
        | "heartbeatAt"
        | "id"
        | "progressCurrent"
        | "progressTotal"
        | "result"
        | "startedAt"
        | "status"
        | "updatedAt"
      >;
      Update: Partial<BackgroundJobRead>;
    };
  },
  { dbTablePrimaryKey: "id" }
>;
