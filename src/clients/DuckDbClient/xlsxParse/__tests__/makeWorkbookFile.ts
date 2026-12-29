import { strToU8, zipSync } from "fflate";
import type { Zippable } from "fflate";

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONSHIPS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

type WorkbookOptions = {
  /** The `<row>` elements of each worksheet, by sheet name in XML form. */
  sheets: Record<string, string>;
  /**
   * The number format of each style from 1 up: a built-in id or a code.
   * Style 0 has no format.
   */
  formats?: ReadonlyArray<number | string>;
  sharedStrings?: readonly string[];
  isDate1904?: boolean;
  /** Extra or replacement ZIP parts, by path. */
  parts?: Record<string, string>;
};

function _makeStylesXml(formats: ReadonlyArray<number | string>): string {
  const customFormats = formats
    .map((format, index) => {
      return typeof format === "string"
        ? `<numFmt numFmtId="${164 + index}" formatCode="${format.replaceAll('"', "&quot;")}"/>`
        : "";
    })
    .join("");
  const styles = [0, ...formats].map((format, index) => {
    return `<xf numFmtId="${typeof format === "string" ? 163 + index : format}"/>`;
  });
  return `<styleSheet xmlns="${MAIN}"><numFmts>${customFormats}</numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs>${styles.join("")}</cellXfs></styleSheet>`;
}

/**
 * Builds a small workbook from raw worksheet XML, so a test states exactly
 * what the file holds instead of what a spreadsheet library would write.
 */
export function makeWorkbookFile(options: Readonly<WorkbookOptions>): File {
  const names = Object.keys(options.sheets);
  const parts: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><workbookPr date1904="${options.isDate1904 ? 1 : 0}"/><sheets>${names
      .map((name, index) => {
        return `<sheet name="${name}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`;
      })
      .join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${names
      .map((_, index) => {
        return `<Relationship Id="rId${index + 1}" Type="${RELATIONSHIPS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`;
      })
      .join("")}</Relationships>`,
    "xl/styles.xml": _makeStylesXml(options.formats ?? []),
    ...(options.sharedStrings
      ? {
          "xl/sharedStrings.xml": `<sst xmlns="${MAIN}">${options.sharedStrings
            .map((text) => {
              return `<si><t xml:space="preserve">${text}</t></si>`;
            })
            .join("")}</sst>`,
        }
      : {}),
    ...Object.fromEntries(
      Object.values(options.sheets).map((rows, index) => {
        return [
          `xl/worksheets/sheet${index + 1}.xml`,
          `<worksheet xmlns="${MAIN}"><sheetData>${rows}</sheetData></worksheet>`,
        ];
      }),
    ),
    ...options.parts,
  };
  const zippable: Zippable = Object.fromEntries(
    Object.entries(parts).map(([path, xml]) => {
      return [path, strToU8(xml)];
    }),
  );
  return new File([Uint8Array.from(zipSync(zippable))], "workbook.xlsx");
}

/** A `<row>` whose cells take their column from their position. */
export function makeRow(...cells: readonly string[]): string {
  return `<row>${cells.join("")}</row>`;
}

/** A number cell, with an optional style index. */
export function makeNumberCell(value: number | string, style = 0): string {
  return `<c s="${style}"><v>${value}</v></c>`;
}

/** A text cell stored inline. */
export function makeTextCell(text: string): string {
  return `<c t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

/** A boolean cell, from the text stored in the file. */
export function makeBooleanCell(value: string): string {
  return `<c t="b"><v>${value}</v></c>`;
}

/** A date stored as ISO text instead of a day count, with a style index. */
export function makeIsoDateCell(value: string, style = 0): string {
  return `<c t="d" s="${style}"><v>${value}</v></c>`;
}
