import { prop } from "@avandar/utils";
import { readXlsxNumberFormats } from "./readXlsxNumberFormats";
import { readXlsxRelationships } from "./readXlsxRelationships";
import { readXlsxRows } from "./readXlsxRows";
import { readXlsxSharedStrings } from "./readXlsxSharedStrings";
import { readXlsxWorkbookSheets } from "./readXlsxWorkbookSheets";
import { XLSX_DOCUMENT_REL } from "./xlsxDocumentRel.constants";
import { XlsxXml } from "./XlsxXml";
import type { XlsxRelationship } from "./readXlsxRelationships";

function _buildPackagePathFromRelationship({
  base,
  target,
  external,
}: XlsxRelationship): string {
  const normalized = target.replaceAll("\\", "/");
  if (
    external ||
    /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(normalized) ||
    /[?#]/.test(normalized)
  ) {
    throw new Error("Invalid workbook relationship");
  }
  const parts = normalized.startsWith("/") ? [] : base.split("/").slice(0, -1);
  decodeURI(normalized)
    .split("/")
    .forEach((part) => {
      if (part === "..") {
        if (!parts.length) {
          throw new Error("Invalid workbook relationship");
        }
        parts.pop();
      } else if (part && part !== ".") {
        parts.push(part);
      }
    });
  return parts.join("/");
}

function _relationship({
  relationships,
  type,
}: {
  relationships: readonly XlsxRelationship[];
  type: string;
}): XlsxRelationship | undefined {
  const matches = relationships.filter((item) => {
    return XLSX_DOCUMENT_REL.some((prefix) => {
      return item.type === `${prefix}/${type}`;
    });
  });
  if (matches.length > 1) {
    throw new Error("Ambiguous workbook relationship");
  }
  return matches[0];
}

function _workbook(bytes: Uint8Array) {
  const root = _relationship({
    relationships: readXlsxRelationships({
      bytes,
      path: "_rels/.rels",
      base: "",
    }),
    type: "officeDocument",
  });
  if (!root) {
    throw new Error("Missing workbook relationship");
  }
  const workbookPath = _buildPackagePathFromRelationship(root);
  const split = workbookPath.lastIndexOf("/");
  const rels = readXlsxRelationships({
    bytes,
    path: `${workbookPath.slice(0, split + 1)}_rels/${workbookPath.slice(split + 1)}.rels`,
    base: workbookPath,
  });
  return { ...readXlsxWorkbookSheets({ bytes, workbookPath }), rels };
}

function _selectSheet({
  sheets,
  rels,
  sheet,
}: ReturnType<typeof _workbook> & { sheet?: string }) {
  const defaultSheet = sheet ?? sheets[0]?.name;
  const info = sheets.find((item) => {
    return item.name === defaultSheet;
  });
  const relationship = rels.find((item) => {
    return item.id === info?.id;
  });
  if (
    !info ||
    !relationship ||
    !XLSX_DOCUMENT_REL.some((prefix) => {
      return relationship.type === `${prefix}/worksheet`;
    })
  ) {
    throw new Error("Worksheet missing");
  }
  return { info, relationship };
}

function _sheetParts({
  bytes,
  rels,
}: {
  bytes: Uint8Array;
  rels: readonly XlsxRelationship[];
}): {
  strings: string[];
  styles: ReturnType<typeof readXlsxNumberFormats>;
} {
  const stringsRel = _relationship({
    relationships: rels,
    type: "sharedStrings",
  });
  const stylesRel = _relationship({
    relationships: rels,
    type: "styles",
  });
  return {
    strings: readXlsxSharedStrings({
      bytes,
      path: stringsRel
        ? _buildPackagePathFromRelationship(stringsRel)
        : undefined,
    }),
    styles: readXlsxNumberFormats({
      bytes,
      path: stylesRel
        ? _buildPackagePathFromRelationship(stylesRel)
        : undefined,
    }),
  };
}

/**
 * Reads the selected OOXML sheet without loading other worksheet parts.
 *
 * Called only by `prepareXlsx`.
 */
export function readXlsxWorksheet({
  input,
  sheet,
}: {
  input: ArrayBuffer;
  sheet?: string;
}): ReturnType<typeof readXlsxRows> & {
  defaultSheet: string;
  sheets: string[];
  date1904: boolean;
} {
  if (input.byteLength > 200 * 1024 * 1024) {
    throw new Error("Workbook exceeds 200 MiB");
  }
  const bytes = new Uint8Array(input);
  const { sheets, date1904, rels } = _workbook(bytes);
  const { info, relationship } = _selectSheet({
    sheets,
    rels,
    sheet,
    date1904,
  });
  const { strings, styles } = _sheetParts({ bytes, rels });
  return {
    ...readXlsxRows({
      bytes: XlsxXml.readXlsxPart({
        bytes: bytes,
        path: _buildPackagePathFromRelationship(relationship),
      }),
      strings,
      styles,
    }),
    defaultSheet: info.name,
    sheets: sheets.map(prop("name")),
    date1904,
  };
}
