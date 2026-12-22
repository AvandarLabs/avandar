import { XlsxXml } from "./XlsxXml";
import type { XlsxCell, XlsxCellStyle } from "./readXlsxRows";

/** Parser state for one worksheet cell before type conversion. */
export type XlsxRawCell = {
  type: string;
  style: number;
  value?: string;
  inline: string;
  hasInline?: boolean;
  inlineRun?: string;
};

function _numericCell({
  value,
  format,
}: {
  value: string;
  format: Pick<XlsxCell, "z" | "legacyFormat" | "classifyFormat">;
}): XlsxCell | undefined {
  if (value.trim() === "") {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number)
    ? { t: "n", v: number, ...format }
    : { t: "s", v: value, z: format.z };
}

function _sharedString({
  value,
  strings,
}: {
  value: string;
  strings: readonly string[];
}): string {
  const index = Number(value);
  if (!/^\d+$/.test(value) || strings[index] === undefined) {
    throw new Error("Invalid shared string reference");
  }
  return strings[index];
}

function _typedCellValue({
  type,
  value,
  strings,
  format,
}: {
  type: string;
  value: string;
  strings: readonly string[];
  format: Pick<XlsxCell, "z" | "legacyFormat" | "classifyFormat">;
}): XlsxCell | undefined {
  switch (type) {
    case "d":
      return { t: "d", v: value, ...format };
    case "str":
      return {
        t: "s",
        v: XlsxXml.makeDecodedExcelTextFromEscapedText(value),
        z: format.z,
      };
    case "e":
      return { t: "e", w: value, z: format.z };
    case "s":
      return { t: "s", v: _sharedString({ value, strings }), z: format.z };
    case "b":
      if (!["0", "1", "true", "false"].includes(value)) {
        throw new Error("Invalid worksheet boolean");
      }
      return { t: "b", v: value === "1" || value === "true", z: format.z };
    case "n":
      return _numericCell({ value, format });
    default:
      throw new Error("Unsupported worksheet cell type");
  }
}

/**
 * Converts one parsed worksheet cell into typed workbook evidence.
 *
 * Called only by `readXlsxRows`.
 */
export function getXlsxCellFromRawCell({
  cell,
  strings,
  styles,
}: {
  cell: XlsxRawCell;
  strings: readonly string[];
  styles: readonly XlsxCellStyle[];
}): XlsxCell | undefined {
  const style = styles[cell.style];
  const z = style?.format ?? "General";
  const format = {
    z,
    legacyFormat: style?.legacyFormat ?? 0,
    classifyFormat: style?.classifyFormat,
  };
  if (cell.type === "inlineStr") {
    return cell.hasInline ? { t: "s", v: cell.inline, z } : undefined;
  }
  if (cell.value === undefined) {
    return undefined;
  }
  return _typedCellValue({
    type: cell.type,
    value: cell.value,
    strings,
    format,
  });
}
