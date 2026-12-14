import { isNonEmptyArray, MIMEType } from "@avandar/utils";
import Papa from "papaparse";
import { match } from "ts-pattern";
import type { RawCellValue, RawDataRow } from "@avandar/utils";

function _unparseGoogleSpreadsheet(data: RawCellValue[][]): string {
  if (!isNonEmptyArray(data)) {
    return "";
  }
  const numColumns = data[0].length;
  // Pad all rows so any columns with missing values get empty strings.
  const paddedData = data.map((row) => {
    if (row.length < numColumns) {
      row.push(...Array(numColumns - row.length).fill(""));
    }
    return row;
  });
  return Papa.unparse(paddedData, { delimiter: ",", newline: "\n" });
}

/**
 * Convert a dataset back into a raw string. Only CSVs are supported for now.
 * @param options
 * @returns
 */
export function unparseDataset(
  options:
    | {
        datasetType: typeof MIMEType.TEXT_CSV;
        data: RawDataRow[];
      }
    | {
        datasetType: typeof MIMEType.APPLICATION_GOOGLE_SPREADSHEET;
        data: RawCellValue[][];
      }
    | {
        datasetType: Exclude<
          MIMEType,
          | typeof MIMEType.TEXT_CSV
          | typeof MIMEType.APPLICATION_GOOGLE_SPREADSHEET
        >;
        data: unknown;
      },
): string {
  return match(options)
    .with({ datasetType: MIMEType.TEXT_CSV }, ({ data }) => {
      return Papa.unparse(data, {
        header: true,
        delimiter: ",",
        newline: "\n",
      });
    })
    .with(
      { datasetType: MIMEType.APPLICATION_GOOGLE_SPREADSHEET },
      ({ data }) => {
        return _unparseGoogleSpreadsheet(data);
      },
    )
    .otherwise(() => {
      throw new Error("Unsupported dataset type for local storage.");
    });
}
