import { msg } from "@lingui/core/macro";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import type { XlsxImportErrorCode } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import type { I18n, MessageDescriptor } from "@lingui/core";

/** What a person sees when a workbook cannot be imported. */
export type XlsxImportErrorCopy = {
  title: string;
  message: string;
};

type CopyDescriptors = {
  title: MessageDescriptor;
  message: MessageDescriptor;
};

const COPY_BY_CODE: Record<XlsxImportErrorCode, CopyDescriptors> = {
  "columns-changed": {
    title: msg`The columns do not match`,
    message: msg`The column names in this workbook do not match the dataset you are updating. Check that you picked the right file and sheet. If this workbook has dates or percentages as column names, import it as a new dataset instead.`,
  },
  "file-too-large": {
    title: msg`This file is too large`,
    message: msg`Avandar can import Excel files up to 200 MB. Split the workbook into smaller files, or save the sheet you need as a CSV file, then upload it.`,
  },
  "legacy-xls": {
    title: msg`Could not read this file`,
    message: msg`Avandar cannot read the older .xls format. Open the file in Excel, save it as an Excel workbook (.xlsx), then upload it again.`,
  },
  "no-data-rows": {
    title: msg`No rows to import`,
    message: msg`This sheet has no rows below its header. Check that you picked the right sheet and the right number of rows to skip.`,
  },
  "not-a-workbook": {
    title: msg`Could not read this file`,
    message: msg`The file is damaged, has a password, or is not an Excel workbook. Open it in the program that created it, save it as an Excel workbook (.xlsx) without a password, then upload it again.`,
  },
  "reader-unavailable": {
    title: msg`Could not load the Excel reader`,
    message: msg`Avandar needs an internet connection the first time it opens an Excel file. Check your connection, then choose the file again.`,
  },
  "sheet-missing": {
    title: msg`Sheet not found`,
    message: msg`The sheet you chose is not in this workbook. It may have been renamed or deleted. Choose another sheet, or check that this is the right file.`,
  },
  "table-too-large": {
    title: msg`This sheet is too large`,
    message: msg`Avandar can import up to 20 million cells from one sheet. Remove rows or columns you do not need, or save the sheet as a CSV file, then upload it.`,
  },
};

const UNKNOWN_FAILURE: CopyDescriptors = {
  title: msg`Could not read this file`,
  message: msg`Avandar could not read this workbook. Open it in Excel, save a new copy, then upload the copy.`,
};

/**
 * Turns a failed workbook import into the title and message a person sees.
 *
 * Chooses by `XlsxImportError.code`. Any other error gets a general message,
 * and its own text is never shown. Used by `useLoadManualUploadFile`,
 * `ResyncDatasetCard`, and `SettleImportJob`.
 */
export function getXlsxImportErrorCopy({
  error,
  i18n,
}: {
  error: unknown;
  i18n: I18n;
}): XlsxImportErrorCopy {
  const { title, message } =
    error instanceof XlsxImportError
      ? COPY_BY_CODE[error.code]
      : UNKNOWN_FAILURE;
  return { title: i18n._(title), message: i18n._(message) };
}
