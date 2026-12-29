import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  PreparedXlsx,
  SniffXlsxOptions,
} from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";

/**
 * Reads one worksheet of an uploaded workbook: its columns, its first rows,
 * and the whole table as Parquet.
 *
 * Every workbook import starts here, before anything is saved: a new upload
 * and a resync through `StartXlsxImport`, and an interrupted one through
 * `resumeXlsxImport`.
 *
 * @throws XlsxImportError when the workbook cannot be imported.
 */
export async function sniffXlsxFile(
  params: Readonly<SniffXlsxOptions>,
): Promise<PreparedXlsx> {
  return await DuckDbClient.sniffXlsx(params);
}
