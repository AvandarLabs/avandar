import * as XLSX from "xlsx";
import { XlsxCalendar } from "./XlsxCalendar/XlsxCalendar";
import { XlsxXml } from "./XlsxXml";
import type { XlsxCellStyle } from "./readXlsxRows";
import type { SaxesTagNS } from "saxes";

const MAX_METADATA_ENTRIES = 100_000;

function _builtinFormat({
  id,
  builtins,
}: {
  id: number;
  builtins: Record<number, string>;
}): string {
  // Locale-dependent date/clock IDs have no unambiguous calendar evidence.
  if ([34, 35, 52, 53, 55, 56].includes(id)) {
    return "0.00";
  }
  if ([32, 33, 75, 76, 78, 79, 80].includes(id)) {
    return "hh:mm:ss";
  }
  if (id === 77) {
    return "yyyy-mm-dd hh:mm:ss";
  }
  if (
    (id >= 27 && id <= 31) ||
    id === 36 ||
    [50, 51, 54, 57, 58, 81].includes(id) ||
    (id >= 71 && id <= 74)
  ) {
    return "m/d/yy";
  }
  if (
    (id >= 5 && id <= 8) ||
    (id >= 41 && id <= 44) ||
    (id >= 59 && id <= 70)
  ) {
    return "0.00";
  }
  return builtins[id] ?? "General";
}

function _openNumberFormat({
  tag,
  parents,
  formats,
  styles,
}: {
  tag: SaxesTagNS;
  parents: string[];
  formats: Map<number, string>;
  styles: number[];
}): void {
  const id = Number(
    XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "numFmtId" }) ?? "0",
  );
  if (parents.join("/") === "styleSheet/numFmts/numFmt") {
    if (formats.size >= MAX_METADATA_ENTRIES) {
      throw new Error("Too many workbook number formats");
    }
    const format =
      XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "formatCode" }) ??
      "General";
    if (format.length > 131072) {
      throw new Error("Workbook number format exceeds string limit");
    }
    formats.set(id, format);
  } else if (parents.join("/") === "styleSheet/cellXfs/xf") {
    if (styles.length >= MAX_METADATA_ENTRIES) {
      throw new Error("Too many workbook styles");
    }
    styles.push(id);
  }
}

function _stylesFromIds({
  styles,
  formats,
  builtins,
}: {
  styles: readonly number[];
  formats: Map<number, string>;
  builtins: Record<number, string>;
}): XlsxCellStyle[] {
  const parsed = new Map<
    string,
    ReturnType<typeof XlsxCalendar.makeXlsxFormatClassifierFromFormat>
  >();
  return styles.map((id) => {
    const explicit = formats.get(id);
    const format = explicit ?? _builtinFormat({ id, builtins });
    const classifyFormat =
      parsed.get(format) ??
      XlsxCalendar.makeXlsxFormatClassifierFromFormat(format);
    parsed.set(format, classifyFormat);
    return { format, legacyFormat: explicit ?? id, classifyFormat };
  });
}

/**
 * Reads cell styles and number formats from the workbook stylesheet.
 *
 * Called only by `readXlsxWorksheet`.
 */
export function readXlsxNumberFormats({
  bytes,
  path,
}: {
  bytes: Uint8Array;
  path: string | undefined;
}): XlsxCellStyle[] {
  if (!path) {
    return [];
  }
  const builtins = XLSX.SSF.get_table();
  const formats = new Map<number, string>();
  const styles: number[] = [];
  XlsxXml.parseXlsxXml({
    bytes: XlsxXml.readXlsxPart({ bytes: bytes, path: path }),
    visitor: {
      open: (tag, parents) => {
        _openNumberFormat({ tag, parents, formats, styles });
      },
    },
  });
  return _stylesFromIds({ styles, formats, builtins });
}
