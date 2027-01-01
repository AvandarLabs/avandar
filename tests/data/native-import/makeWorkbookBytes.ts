/* oxlint-disable import/extensions -- Node needs source extensions. */
import { strToU8, zipSync } from "fflate";
import { escapeXml } from "./workbookCellUtils.ts";
import type { Sheet, Workbook } from "./workbookCellUtils.ts";
import type { Zippable } from "fflate";

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONSHIPS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const CONTENT_TYPES =
  "application/vnd.openxmlformats-officedocument.spreadsheetml";

/**
 * Makes the bytes of a workbook the same on every run. A ZIP file keeps the
 * local time without its zone.
 */
const FILE_DATE = new Date(2026, 0, 1);

/** The number of a workbook's first own number format. */
const FIRST_OWN_FORMAT = 164;

function _getColumnLetters(column: number): string {
  const last = String.fromCharCode(65 + ((column - 1) % 26));
  const rest = Math.floor((column - 1) / 26);
  return rest > 0 ? `${_getColumnLetters(rest)}${last}` : last;
}

function _makeSheetXmlAndAddSharedTexts(options: {
  sheet: Sheet;
  /** The shared texts so far. New ones are added. */
  sharedTexts: string[];
}): string {
  const { sheet, sharedTexts } = options;
  const { row: firstRow, column: firstColumn } = sheet.start ?? {
    row: 1,
    column: 1,
  };
  const rows = sheet.rows.map((cells, rowIndex) => {
    const row = firstRow + rowIndex;
    const xml = cells.map((cell, columnIndex) => {
      if (cell === undefined) {
        return "";
      }
      const reference = `${_getColumnLetters(firstColumn + columnIndex)}${row}`;
      const attributes = [
        `r="${reference}"`,
        ...(cell.style === undefined ? [] : [`s="${cell.style}"`]),
        ...(cell.type === undefined ? [] : [`t="${cell.type}"`]),
      ].join(" ");
      const content =
        cell.shared === undefined
          ? cell.content
          : `<v>${sharedTexts.push(cell.shared) - 1}</v>`;
      return content === undefined
        ? `<c ${attributes}/>`
        : `<c ${attributes}>${content}</c>`;
    });
    return cells.length === 0 ? "" : `<row r="${row}">${xml.join("")}</row>`;
  });
  return `<worksheet xmlns="${MAIN}"><sheetData>${rows.join("")}</sheetData></worksheet>`;
}

function _makeStylesXml(formats: ReadonlyArray<number | string>): string {
  const ownFormats = formats.flatMap((format, index) => {
    return typeof format === "string"
      ? [
          `<numFmt numFmtId="${FIRST_OWN_FORMAT + index}" formatCode="${escapeXml(format)}"/>`,
        ]
      : [];
  });
  const styles = [0, ...formats].map((format, index) => {
    const id =
      typeof format === "string" ? FIRST_OWN_FORMAT + index - 1 : format;
    return `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`;
  });
  return [
    `<styleSheet xmlns="${MAIN}">`,
    ownFormats.length === 0
      ? ""
      : `<numFmts count="${ownFormats.length}">${ownFormats.join("")}</numFmts>`,
    `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>`,
    `<fills count="1"><fill><patternFill patternType="none"/></fill></fills>`,
    `<borders count="1"><border/></borders>`,
    `<cellStyleXfs count="1"><xf numFmtId="0"/></cellStyleXfs>`,
    `<cellXfs count="${styles.length}">${styles.join("")}</cellXfs>`,
    `</styleSheet>`,
  ].join("");
}

function _makeWorkbookXml(workbook: Workbook): string {
  const sheets = workbook.sheets.map((sheet, index) => {
    const state = sheet.isHidden ? ' state="hidden"' : "";
    return `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}"${state} r:id="rId${index + 1}"/>`;
  });
  const dateSystem = workbook.isDate1904 ? ' date1904="1"' : "";
  return `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><workbookPr${dateSystem}/><sheets>${sheets.join("")}</sheets></workbook>`;
}

/** The entries that list a workbook's parts, for its sheets at `sheetPaths`. */
function _makeManifestXml(sheetPaths: readonly string[]): {
  relationships: string;
  contentTypes: string;
} {
  const relationships = [
    ...sheetPaths.map((target) => {
      return { type: "worksheet", target };
    }),
    { type: "styles", target: "styles.xml" },
    { type: "sharedStrings", target: "sharedStrings.xml" },
  ].map(({ type, target }, index) => {
    return `<Relationship Id="rId${index + 1}" Type="${RELATIONSHIPS}/${type}" Target="${target}"/>`;
  });
  const contentTypes = [
    { path: "workbook.xml", type: "sheet.main" },
    { path: "styles.xml", type: "styles" },
    { path: "sharedStrings.xml", type: "sharedStrings" },
    ...sheetPaths.map((sheetPath) => {
      return { path: sheetPath, type: "worksheet" };
    }),
  ].map((part) => {
    return `<Override PartName="/xl/${part.path}" ContentType="${CONTENT_TYPES}.${part.type}+xml"/>`;
  });
  return {
    relationships: relationships.join(""),
    contentTypes: contentTypes.join(""),
  };
}

/**
 * Builds a workbook from the XML of its cells, so a sample has exactly what it
 * is about. SheetJS leaves out number formats and the date system.
 */
export function makeWorkbookBytes(
  workbook: Readonly<Workbook>,
): Uint8Array {
  const sharedTexts: string[] = [];
  const sheets = workbook.sheets.map((sheet, index) => {
    return {
      path: `worksheets/sheet${index + 1}.xml`,
      xml: _makeSheetXmlAndAddSharedTexts({ sheet, sharedTexts }),
    };
  });
  const { relationships, contentTypes } = _makeManifestXml(
    sheets.map((sheet) => {
      return sheet.path;
    }),
  );
  const texts = sharedTexts.map((text) => {
    return `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`;
  });
  const parts: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${contentTypes}</Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": _makeWorkbookXml(workbook),
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${relationships}</Relationships>`,
    "xl/styles.xml": _makeStylesXml(workbook.formats ?? []),
    "xl/sharedStrings.xml": `<sst xmlns="${MAIN}" count="${texts.length}" uniqueCount="${texts.length}">${texts.join("")}</sst>`,
    ...Object.fromEntries(
      sheets.map((sheet) => {
        return [`xl/${sheet.path}`, sheet.xml];
      }),
    ),
  };
  const files: Zippable = Object.fromEntries(
    Object.entries(parts).map(([name, xml]) => {
      return [name, strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n${xml}`)];
    }),
  );
  return zipSync(files, { mtime: FILE_DATE });
}
