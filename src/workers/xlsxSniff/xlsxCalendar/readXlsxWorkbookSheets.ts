import { XLSX_DOCUMENT_REL } from "./xlsxDocumentRel.constants";
import { XlsxXml } from "./XlsxXml";
import type { SaxesTagNS } from "saxes";

const MAX_METADATA_ENTRIES = 100_000;

type WorkbookSheetState = {
  sheets: Array<{ name: string; id: string }>;
  date1904: boolean;
  seenNames: Set<string>;
  seenIds: Set<string>;
};

function _openWorkbookTag({
  tag,
  path,
  state,
}: {
  tag: SaxesTagNS;
  path: string[];
  state: WorkbookSheetState;
}): void {
  if (path.join("/") === "workbook/workbookPr") {
    state.date1904 = ["1", "true"].includes(
      XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "date1904" }) ?? "",
    );
  }
  if (path.join("/") !== "workbook/sheets/sheet") {
    return;
  }
  const rawName = XlsxXml.getXlsxAttributeFromTag({
    tag: tag,
    name: "name",
  });
  const name =
    rawName === undefined
      ? undefined
      : XlsxXml.makeDecodedExcelTextFromEscapedText(rawName);
  const id = Object.values(tag.attributes).find((attribute) => {
    return (
      attribute.local === "id" && XLSX_DOCUMENT_REL.includes(attribute.uri)
    );
  })?.value;
  if (
    !name ||
    !id ||
    state.seenNames.has(name.toLowerCase()) ||
    state.seenIds.has(id) ||
    state.seenNames.size >= MAX_METADATA_ENTRIES
  ) {
    throw new Error("Invalid worksheet relationship");
  }
  state.seenNames.add(name.toLowerCase());
  state.seenIds.add(id);
  state.sheets.push({ name, id });
}

/**
 * Reads sheet names and the workbook date system from workbook.xml.
 *
 * Called only by `readXlsxWorksheet`.
 */
export function readXlsxWorkbookSheets({
  bytes,
  workbookPath,
}: {
  bytes: Uint8Array;
  workbookPath: string;
}): {
  sheets: Array<{ name: string; id: string }>;
  date1904: boolean;
} {
  const state: WorkbookSheetState = {
    sheets: [],
    date1904: false,
    seenNames: new Set<string>(),
    seenIds: new Set<string>(),
  };
  XlsxXml.parseXlsxXml({
    bytes: XlsxXml.readXlsxPart({ bytes: bytes, path: workbookPath }),
    visitor: {
      open: (tag, path) => {
        _openWorkbookTag({ tag, path, state });
      },
    },
  });
  return { sheets: state.sheets, date1904: state.date1904 };
}
