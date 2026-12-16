import { Model } from "@avandar/models";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RoleLevel } from "$/models/Permissions/Permissions";

/** Shared mutable mock state read by `DatasetActionsMenu` test suites. */
export type MenuPermissionState = {
  resourceRole: RoleLevel | undefined;
  isLoadingResourceRole: boolean;
  canEditDictionaries: boolean;
  canViewDictionaries: boolean;
  canEditDataset: boolean;
  hasBindings: boolean;
  hasBindingsError: boolean;
  hasDictionaries: boolean;
  isLoadingDictionaries: boolean;
  hasDictionariesError: boolean;
  isLoadingLinkedDatasets: boolean;
  combiningCrosswalk: unknown;
  isLoadingCombiningCrosswalk: boolean;
  hasCombiningCrosswalkError: boolean;
  combiningCrosswalkOptions: unknown;
  deleteOptions: { onError?: (error: Error) => void } | undefined;
};

/** Creates default mock state for `DatasetActionsMenu` tests. */
export function createDatasetActionsMenuPermissionState(): MenuPermissionState {
  return {
    resourceRole: "admin",
    isLoadingResourceRole: false,
    canEditDictionaries: true,
    canViewDictionaries: true,
    canEditDataset: true,
    hasBindings: false,
    hasBindingsError: false,
    hasDictionaries: true,
    isLoadingDictionaries: false,
    hasDictionariesError: false,
    isLoadingLinkedDatasets: false,
    combiningCrosswalk: undefined,
    isLoadingCombiningCrosswalk: false,
    hasCombiningCrosswalkError: false,
    combiningCrosswalkOptions: undefined,
    deleteOptions: undefined,
  };
}

/** Resets `state` to defaults before each `DatasetActionsMenu` test. */
export function resetDatasetActionsMenuPermissionState(
  state: MenuPermissionState,
): void {
  Object.assign(state, createDatasetActionsMenuPermissionState());
}

/** CSV dataset fixture used by `DatasetActionsMenu` tests. */
export const ACTIONS_MENU_TEST_DATASET = Model.make("Dataset", {
  id: "00000000-0000-4000-8000-00000000000a" as Dataset.Id,
  name: "Kings line list",
  sourceType: "csv_file",
  workspaceId:
    "00000000-0000-4000-8000-000000000001" as Dataset.T["workspaceId"],
  ownerId: "00000000-0000-4000-8000-000000000003" as Dataset.T["ownerId"],
  ownerProfileId:
    "00000000-0000-4000-8000-000000000004" as Dataset.T["ownerProfileId"],
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  dateOfLastSync: undefined,
  description: undefined,
  isRestricted: false,
});

/** Virtual dataset fixture used by `DatasetActionsMenu` tests. */
export const ACTIONS_MENU_TEST_VIRTUAL_DATASET = {
  ...ACTIONS_MENU_TEST_DATASET,
  sourceType: "virtual",
} as Dataset.T;
