import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { PreparedXlsx } from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";
import type {
  LocalDatasetCsvParseOptions,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";

/** Source input for a background import job. */
export type BackgroundTranscodeSource =
  | { kind: "csv"; file: File; options: LocalDatasetCsvParseOptions }
  | {
      kind: "xlsx";
      file: File;
      options: LocalDatasetXlsxParseOptions;
      owner: string;
      prepare?: () => Promise<{
        prepared?: PreparedXlsx;
        savedColumns?: readonly DatasetColumn.T[];
      }>;
      prepared?: PreparedXlsx;
      savedColumns?: readonly DatasetColumn.T[];
    };

/** Parameters for one background parquet transcode. */
export type RunBackgroundParquetTranscodingParams = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  userId: User.Id;
  displayName?: string;
  source: BackgroundTranscodeSource;
  lease?: DatasetDuckDbLease;
  signal?: AbortSignal;
  isShownByCaller?: boolean;
};
