/** Identifiers and the base data page row the transition tests build on. */
import { Model } from "@avandar/models";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Data page ID available to data page client tests. */
export const DATA_PAGE_ID =
  "11111111-1111-4111-8111-111111111111" as DataPage.Id;
/** Workspace ID available to data page client tests. */
export const WORKSPACE_ID =
  "22222222-2222-4222-8222-222222222222" as Workspace.Id;
/** Dataset ids available to data page client tests. */
export const DATASET_IDS = [
  "33333333-3333-4333-8333-333333333333" as Dataset.Id,
  "44444444-4444-4444-8444-444444444444" as Dataset.Id,
  "55555555-5555-4555-8555-555555555555" as Dataset.Id,
  "66666666-6666-4666-8666-666666666666" as Dataset.Id,
] as const;
/** Snapshot revision available to data page client tests. */
export const SNAPSHOT_REVISION = "99999999-9999-4999-8999-999999999999";
/** Previous revision available to data page client tests. */
export const PREVIOUS_REVISION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
/** Cleanup revision available to data page client tests. */
export const CLEANUP_REVISION = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
/** Winning revision available to data page client tests. */
export const WINNING_REVISION = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

/** The data page row state the database mocks keep between calls. */
export type VisibilityState = {
  current: DataPage.Visibility;
  isDataPageDeleted: boolean;
  pending: DataPage.Visibility | undefined;
  snapshotRevision: string | undefined;
  pendingSnapshotRevision: string | undefined;
  shouldUpdateSnapshotRevision: boolean;
  snapshotTransitionKind: DataPage.SnapshotTransitionKind | undefined;
  snapshotTransitionPriorRevision: string | undefined;
  snapshotTransitionPriorVisibility: DataPage.Visibility | undefined;
  snapshotTransitionRevision: string | undefined;
  snapshotTransitionTargetVisibility: DataPage.Visibility | undefined;
  updatedAt: string;
};

/** Applies snapshot transition fields from an update payload onto state. */
export function applyTransitionFieldsToState(
  options: Readonly<{
    updateModel: Record<string, unknown>;
    visibilityState: VisibilityState;
  }>,
): void {
  const { updateModel, visibilityState } = options;
  const stringValue = (key: string) => {
    return typeof updateModel[key] === "string" ? updateModel[key] : undefined;
  };
  if ("snapshotTransitionKind" in updateModel) {
    visibilityState.snapshotTransitionKind = stringValue(
      "snapshotTransitionKind",
    ) as VisibilityState["snapshotTransitionKind"];
  }
  if ("snapshotTransitionPriorRevision" in updateModel) {
    visibilityState.snapshotTransitionPriorRevision = stringValue(
      "snapshotTransitionPriorRevision",
    );
  }
  if ("snapshotTransitionPriorVisibility" in updateModel) {
    visibilityState.snapshotTransitionPriorVisibility = stringValue(
      "snapshotTransitionPriorVisibility",
    ) as VisibilityState["snapshotTransitionPriorVisibility"];
  }
  if ("snapshotTransitionRevision" in updateModel) {
    visibilityState.snapshotTransitionRevision = stringValue(
      "snapshotTransitionRevision",
    );
  }
  if ("snapshotTransitionTargetVisibility" in updateModel) {
    visibilityState.snapshotTransitionTargetVisibility = stringValue(
      "snapshotTransitionTargetVisibility",
    ) as VisibilityState["snapshotTransitionTargetVisibility"];
  }
}

/** Data page available to data page client tests. */
export const DATA_PAGE = Model.make("DataPage", {
  id: DATA_PAGE_ID,
  workspaceId: WORKSPACE_ID,
  config: {},
  createdAt: "2026-08-14T00:00:00.000Z",
  description: undefined,
  visibility: "draft",
  isPublic: false,
  isRestricted: false,
  pageType: "dashboard",
  name: "Dashboard",
  ownerId: "77777777-7777-4777-8777-777777777777" as DataPage.T["ownerId"],
  ownerProfileId:
    "88888888-8888-4888-8888-888888888888" as DataPage.T["ownerProfileId"],
  slug: "existing-slug",
  updatedAt: "2026-08-14T00:00:00.000Z",
});
