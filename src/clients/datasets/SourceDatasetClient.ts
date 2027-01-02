import { createServiceClient } from "@avandar/clients";
import { withQueryHooks } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { CsvFileDatasetClient } from "./source-datasets/CsvFileDatasetClient";
import { GoogleSheetsDatasetClient } from "./source-datasets/GoogleSheetsDatasetClient";
import { OpenDataDatasetClient } from "./source-datasets/OpenDataDatasetClient";
import { PdfFileDatasetClient } from "./source-datasets/PdfFileDatasetClient";
import { PostgresTableDatasetClient } from "./source-datasets/PostgresTableDatasetClient";
import { VirtualDatasetClient } from "./source-datasets/VirtualDatasetClient";
import { XlsxFileDatasetClient } from "./source-datasets/XlsxFileDatasetClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { Registry } from "@avandar/utils";

const SourceDatasetClientRegistry = {
  csv_file: CsvFileDatasetClient,
  google_sheets: GoogleSheetsDatasetClient,
  open_data: OpenDataDatasetClient,
  pdf_file: PdfFileDatasetClient,
  postgres_table: PostgresTableDatasetClient,
  virtual: VirtualDatasetClient,
  xlsx_file: XlsxFileDatasetClient,
} satisfies Registry<DatasetSource.SourceType>;

/** Source dataset client available to datasets callers. */
export const SourceDatasetClient = withQueryHooks(
  createServiceClient("SourceDatasetClient").mixin(() => {
    return {
      members: {
        update: async <TSourceType extends DatasetSource.SourceType>({
          sourceType,
          from,
          data,
        }: {
          sourceType: TSourceType;
          /** The source record as the person saw it. */
          from: DatasetSource.T<TSourceType>;
          data: DatasetSource.T<TSourceType, "Update">;
        }): Promise<DatasetSource.T<TSourceType>> => {
          const SourceClient = SourceDatasetClientRegistry[sourceType];
          const updatedDataset = await SourceClient.update({
            from,
            data,
            /* oxlint-disable-next-line typescript/no-explicit-any --
               A union of clients takes only the intersection of their params */
          } as any);
          return updatedDataset as DatasetSource.T<TSourceType>;
        },
        getByDatasetId: async ({
          sourceType,
          datasetId,
        }: {
          sourceType: DatasetSource.SourceType;
          datasetId: Dataset.Id;
        }) => {
          const SourceClient = SourceDatasetClientRegistry[sourceType];
          return await SourceClient.getOne(
            where("dataset_id", "eq", datasetId),
          );
        },
      },
    };
  }),
  {
    queryFns: ["getByDatasetId"],
    mutationFns: [],
  },
);
