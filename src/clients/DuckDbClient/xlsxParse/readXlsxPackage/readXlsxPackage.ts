import { strFromU8, unzipSync } from "fflate";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import { XlsxNumberFormat } from "@/clients/DuckDbClient/xlsxParse/XlsxNumberFormat/XlsxNumberFormat";
import type { XlsxNumberFormatKind } from "@/clients/DuckDbClient/xlsxParse/XlsxNumberFormat/XlsxNumberFormat";

const WORKBOOK_PATH = "xl/workbook.xml";
const RELATIONSHIPS_PATH = "xl/_rels/workbook.xml.rels";
const STYLES_PATH = "xl/styles.xml";
const MAX_UNICODE_CODE_POINT = 0x10ffff;
const NAMED_ENTITIES: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["apos", "'"],
  ["gt", ">"],
  ["lt", "<"],
  ["quot", '"'],
]);

/** The parts of a workbook needed before reading a worksheet's cells. */
export type XlsxPackage = {
  /** Every worksheet, in tab order. Chart sheets are left out. */
  sheets: Array<{ name: string; path: string }>;
  isDate1904: boolean;
  /** The number format kind of each cell style, by style index. */
  styleKinds: XlsxNumberFormatKind[];
};

function _decodeXmlText(text: string): string {
  return text.replace(
    /&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi,
    (
      entity,
      hex: string | undefined,
      decimal: string | undefined,
      name: string | undefined,
    ) => {
      if (hex || decimal) {
        const codePoint = hex ? parseInt(hex, 16) : Number(decimal);
        return codePoint <= MAX_UNICODE_CODE_POINT
          ? String.fromCodePoint(codePoint)
          : entity;
      }
      return NAMED_ENTITIES.get(name ?? "") ?? entity;
    },
  );
}

/** The attributes of every element named `tagName`, whatever its prefix. */
function _readAttributes({
  xml,
  tagName,
}: {
  xml: string;
  tagName: string;
}): Array<Map<string, string>> {
  const elements = xml.matchAll(
    new RegExp(
      `<(?:\\w+:)?${tagName}(\\s(?:[^>"']|"[^"]*"|'[^']*')*)?/?>`,
      "g",
    ),
  );
  return Array.from(elements, ([, attributes = ""]) => {
    return new Map(
      Array.from(
        attributes.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
        ([, name, doubleQuoted, singleQuoted]) => {
          return [
            name!.replace(/^\w+:/, ""),
            _decodeXmlText(doubleQuoted ?? singleQuoted ?? ""),
          ];
        },
      ),
    );
  });
}

function _readStyleKinds(stylesXml: string): XlsxNumberFormatKind[] {
  const [customFormatsXml = ""] =
    /<(?:\w+:)?numFmts(?:\s(?:[^>"'/]|"[^"]*"|'[^']*')*)?>[\s\S]*?<\/(?:\w+:)?numFmts\s*>/.exec(
      stylesXml,
    ) ?? [];
  const customKinds = new Map(
    _readAttributes({ xml: customFormatsXml, tagName: "numFmt" }).map(
      (format) => {
        return [
          Number(format.get("numFmtId")),
          XlsxNumberFormat.fromFormatCode(format.get("formatCode") ?? ""),
        ];
      },
    ),
  );
  const [cellStylesXml = ""] =
    /<(?:\w+:)?cellXfs(?:\s(?:[^>"'/]|"[^"]*"|'[^']*')*)?>[\s\S]*?<\/(?:\w+:)?cellXfs\s*>/.exec(
      stylesXml,
    ) ?? [];
  return _readAttributes({ xml: cellStylesXml, tagName: "xf" }).map((style) => {
    const formatId = Number(style.get("numFmtId") ?? 0);
    return (
      customKinds.get(formatId) ??
      XlsxNumberFormat.fromBuiltInFormatId(formatId)
    );
  });
}

function _readSheets({
  workbookXml,
  relationshipsXml,
}: {
  workbookXml: string;
  relationshipsXml: string;
}): XlsxPackage["sheets"] {
  const worksheetPaths = new Map(
    _readAttributes({ xml: relationshipsXml, tagName: "Relationship" })
      .filter((relationship) => {
        return relationship.get("Type")?.endsWith("/worksheet");
      })
      .map((relationship) => {
        const target = relationship.get("Target") ?? "";
        return [
          relationship.get("Id"),
          target.startsWith("/") ? target.slice(1) : `xl/${target}`,
        ];
      }),
  );
  return _readAttributes({ xml: workbookXml, tagName: "sheet" }).flatMap(
    (sheet) => {
      const path = worksheetPaths.get(sheet.get("id"));
      return path ? [{ name: sheet.get("name") ?? "", path }] : [];
    },
  );
}

/**
 * Reads a workbook's sheet list, date system, and cell styles.
 *
 * DuckDB reads the cell values itself but does not report any of this. Called
 * only by `sniffXlsx`, before `scanXlsxSheet`.
 *
 * @throws XlsxImportError `not-a-workbook` when the file is not a ZIP or lacks
 * the parts every workbook has.
 */
export function readXlsxPackage(bytes: Uint8Array): XlsxPackage {
  const parts = (() => {
    try {
      return unzipSync(bytes, {
        filter: ({ name }) => {
          return [WORKBOOK_PATH, RELATIONSHIPS_PATH, STYLES_PATH].includes(
            name,
          );
        },
      });
    } catch (cause) {
      throw new XlsxImportError({ code: "not-a-workbook", cause });
    }
  })();
  const { [WORKBOOK_PATH]: workbook, [RELATIONSHIPS_PATH]: relationships } =
    parts;
  if (!workbook || !relationships) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
  const workbookXml = strFromU8(workbook);
  const [properties] = _readAttributes({
    xml: workbookXml,
    tagName: "workbookPr",
  });
  const styles = parts[STYLES_PATH];
  return {
    sheets: _readSheets({
      workbookXml,
      relationshipsXml: strFromU8(relationships),
    }),
    isDate1904: ["1", "true"].includes(properties?.get("date1904") ?? ""),
    styleKinds: styles ? _readStyleKinds(strFromU8(styles)) : [],
  };
}
