import { t } from "@lingui/core/macro";
import type { AppLinksRecord } from "./AppLinks";

type DataManagerCrosswalkViewOptions = {
  workspaceSlug: string;
  crosswalkId: string;
  crosswalkName: string;
  step?: "datasets" | "map" | "combine";
  layoutId?: string;
};

/** Data Manager navigation links spread into `AppLinks`. */
export const DATA_MANAGER_LINKS = {
  dataManagerHome: (workspaceSlug: string) => {
    return {
      key: "data-manager",
      to: "/$workspaceSlug/data-manager" as const,
      params: { workspaceSlug },
      label: (): string => {
        return t`Data Sources`;
      },
      isAvailableOffline: true,
    };
  },
  dataManagerDatasetView: ({
    workspaceSlug,
    datasetId,
    datasetName,
  }: {
    workspaceSlug: string;
    datasetId: string;
    datasetName: string;
  }) => {
    return {
      key: "data-manager-dataset-view",
      to: "/$workspaceSlug/data-manager/$datasetId" as const,
      params: {
        workspaceSlug,
        datasetId,
      },
      label: () => {
        return datasetName;
      },
      isAvailableOffline: true,
    };
  },
  dataManagerApplyDictionaries: ({
    workspaceSlug,
    datasetId,
  }: {
    workspaceSlug: string;
    datasetId: string;
  }) => {
    return {
      key: "data-manager-apply-dictionaries",
      to: "/$workspaceSlug/data-manager/$datasetId/apply-dictionaries" as const,
      params: { workspaceSlug, datasetId },
      label: (): string => {
        return t`Apply dictionaries`;
      },
      // Matching runs on the device. Only attaching needs a connection, and
      // the Attach step gates that button itself.
      isAvailableOffline: true,
    };
  },
  dataManagerDictionaryView: ({
    workspaceSlug,
    dictionaryId,
    dictionaryName,
  }: {
    workspaceSlug: string;
    dictionaryId: string;
    dictionaryName: string;
  }) => {
    return {
      key: "data-manager-dictionary-view",
      to: "/$workspaceSlug/data-manager/dictionaries/$dictionaryId" as const,
      params: {
        workspaceSlug,
        dictionaryId,
      },
      label: () => {
        return dictionaryName;
      },
      isAvailableOffline: true,
    };
  },
  dataManagerNewDictionary: (workspaceSlug: string) => {
    return {
      key: "data-manager-new-dictionary",
      to: "/$workspaceSlug/data-manager/dictionaries/new" as const,
      params: { workspaceSlug },
      label: (): string => {
        return t`New dictionary`;
      },
      // Reading datasets and labeling work offline. Only saving needs a
      // connection, and the Save step gates that button itself.
      isAvailableOffline: true,
    };
  },
  dataManagerNewCrosswalk: (workspaceSlug: string) => {
    return {
      key: "data-manager-new-crosswalk",
      to: "/$workspaceSlug/data-manager/crosswalks/new" as const,
      params: { workspaceSlug },
      label: (): string => {
        return t`New crosswalk`;
      },
      // Choosing datasets and grouping layouts run on the device. Only
      // saving needs a connection, and saving says so when offline.
      isAvailableOffline: true,
    };
  },
  dataManagerCrosswalkView: ({
    workspaceSlug,
    crosswalkId,
    crosswalkName,
    step,
    layoutId,
  }: DataManagerCrosswalkViewOptions) => {
    return {
      key: "data-manager-crosswalk-view",
      to: "/$workspaceSlug/data-manager/crosswalks/$crosswalkId" as const,
      params: { workspaceSlug, crosswalkId },
      search: { step, layoutId },
      label: () => {
        return crosswalkName;
      },
      // A crosswalk read from the persisted cache can be mapped offline.
      // Saving says so when there is no connection.
      isAvailableOffline: true,
    };
  },
  dataImport: (workspaceSlug: string) => {
    return {
      key: "dataImport",
      to: "/$workspaceSlug/data-manager/data-import" as const,
      params: {
        workspaceSlug: workspaceSlug,
      },
      label: (): string => {
        return t`Import data`;
      },
      isAvailableOffline: true,
    };
  },
} as const satisfies AppLinksRecord;
