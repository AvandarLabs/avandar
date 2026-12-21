import * as XLSX from "xlsx";
import { readXlsxRows } from "./readXlsxRows";
import { parseXlsxFormat } from "./xlsxCalendar";
import {
  parseXlsxXml,
  xlsxAttribute,
  readXlsxPart,
  decodeExcelText,
} from "./xlsxXml";
import type { XlsxCellStyle } from "./readXlsxRows";

const DOCUMENT_REL = [
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  "http://purl.oclc.org/ooxml/officeDocument/relationships",
];

function _resolve({ base, target, external }: Relationship): string {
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

type Relationship = {
  id: string;
  type: string;
  target: string;
  base: string;
  external: boolean;
};
const MAX_METADATA_ENTRIES = 100_000;
function _relationships({
  bytes,
  path,
  base,
}: {
  bytes: Uint8Array;
  path: string;
  base: string;
}): Relationship[] {
  const relationships: Relationship[] = [];
  const seen = new Set<string>();
  parseXlsxXml(
    readXlsxPart(bytes, path),
    {
      open: (tag, parents) => {
        if (parents.join("/") !== "Relationships/Relationship") {
          return;
        }
        const id = xlsxAttribute(tag, "Id");
        const type = xlsxAttribute(tag, "Type");
        const target = xlsxAttribute(tag, "Target");
        if (
          !id ||
          !type ||
          !target ||
          seen.has(id) ||
          seen.size >= MAX_METADATA_ENTRIES
        ) {
          throw new Error("Invalid workbook relationship");
        }
        seen.add(id);
        relationships.push({
          id,
          type,
          target,
          base,
          external:
            xlsxAttribute(tag, "TargetMode")?.toLowerCase() === "external",
        });
      },
    },
    "relationships",
  );
  return relationships;
}

function _relationship({
  relationships,
  type,
}: {
  relationships: Relationship[];
  type: string;
}): Relationship | undefined {
  const matches = relationships.filter((item) => {
    return DOCUMENT_REL.some((prefix) => {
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
    relationships: _relationships({ bytes, path: "_rels/.rels", base: "" }),
    type: "officeDocument",
  });
  if (!root) {
    throw new Error("Missing workbook relationship");
  }
  const workbookPath = _resolve(root);
  const split = workbookPath.lastIndexOf("/");
  const rels = _relationships({
    bytes,
    path: `${workbookPath.slice(0, split + 1)}_rels/${workbookPath.slice(split + 1)}.rels`,
    base: workbookPath,
  });
  return { ..._readWorkbookSheets({ bytes, workbookPath }), rels };
}

function _readWorkbookSheets({
  bytes,
  workbookPath,
}: {
  bytes: Uint8Array;
  workbookPath: string;
}) {
  const sheets: Array<{ name: string; id: string }> = [];
  let date1904 = false;
  const seenNames = new Set<string>();
  const seenIds = new Set<string>();
  parseXlsxXml(readXlsxPart(bytes, workbookPath), {
    open: (tag, path) => {
      if (path.join("/") === "workbook/workbookPr") {
        date1904 = ["1", "true"].includes(xlsxAttribute(tag, "date1904") ?? "");
      }
      if (path.join("/") === "workbook/sheets/sheet") {
        const rawName = xlsxAttribute(tag, "name");
        const name =
          rawName === undefined ? undefined : decodeExcelText(rawName);
        const id = Object.values(tag.attributes).find((attribute) => {
          return (
            attribute.local === "id" && DOCUMENT_REL.includes(attribute.uri)
          );
        })?.value;
        if (
          !name ||
          !id ||
          seenNames.has(name.toLowerCase()) ||
          seenIds.has(id) ||
          seenNames.size >= MAX_METADATA_ENTRIES
        ) {
          throw new Error("Invalid worksheet relationship");
        }
        seenNames.add(name.toLowerCase());
        seenIds.add(id);
        sheets.push({ name, id });
      }
    },
  });
  return { sheets, date1904 };
}

function _sharedStrings({
  bytes,
  path,
}: {
  bytes: Uint8Array;
  path: string | undefined;
}): string[] {
  const strings: string[] = [];
  if (!path) {
    return strings;
  }
  let value = "";
  let runText = "";
  let estimatedBytes = 0;
  parseXlsxXml(readXlsxPart(bytes, path), {
    open: (_, parents) => {
      if (parents.join("/") === "sst/si") {
        value = "";
      } else if (["sst/si/t", "sst/si/r/t"].includes(parents.join("/"))) {
        runText = "";
      }
    },
    text: (text, parents) => {
      if (["sst/si/t", "sst/si/r/t"].includes(parents.join("/"))) {
        runText += text;
        if (value.length + runText.length > 131072) {
          throw new Error("Workbook string too large");
        }
      }
    },
    close: (parents) => {
      if (["sst/si/t", "sst/si/r/t"].includes(parents.join("/"))) {
        value += decodeExcelText(runText);
      }
      if (parents.join("/") === "sst/si") {
        estimatedBytes += 32 + value.length * 2;
        if (estimatedBytes > 128 * 1024 * 1024) {
          throw new Error("Workbook shared strings memory budget exceeded");
        }
        strings.push(value);
      }
    },
  });
  return strings;
}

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

function _numberFormats({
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
  parseXlsxXml(readXlsxPart(bytes, path), {
    open: (tag, parents) => {
      const id = Number(xlsxAttribute(tag, "numFmtId") ?? "0");
      if (parents.join("/") === "styleSheet/numFmts/numFmt") {
        if (formats.size >= MAX_METADATA_ENTRIES) {
          throw new Error("Too many workbook number formats");
        }
        const format = xlsxAttribute(tag, "formatCode") ?? "General";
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
    },
  });
  const parsed = new Map<string, ReturnType<typeof parseXlsxFormat>>();
  return styles.map((id) => {
    const explicit = formats.get(id);
    const format = explicit ?? _builtinFormat({ id, builtins });
    const classifyFormat = parsed.get(format) ?? parseXlsxFormat(format);
    parsed.set(format, classifyFormat);
    return { format, legacyFormat: explicit ?? id, classifyFormat };
  });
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
    !DOCUMENT_REL.some((prefix) => {
      return relationship.type === `${prefix}/worksheet`;
    })
  ) {
    throw new Error("Worksheet missing");
  }
  return { info, relationship };
}

/** Reads the selected OOXML sheet without loading other worksheet parts. */
export function readXlsxWorksheet(
  input: ArrayBuffer,
  sheet?: string,
): ReturnType<typeof readXlsxRows> & {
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
  const stringsRel = _relationship({
    relationships: rels,
    type: "sharedStrings",
  });
  const strings = _sharedStrings({
    bytes,
    path: stringsRel ? _resolve(stringsRel) : undefined,
  });
  const stylesRel = _relationship({ relationships: rels, type: "styles" });
  const styles = _numberFormats({
    bytes,
    path: stylesRel ? _resolve(stylesRel) : undefined,
  });
  return {
    ...readXlsxRows({
      bytes: readXlsxPart(bytes, _resolve(relationship)),
      strings,
      styles,
    }),
    defaultSheet: info.name,
    sheets: sheets.map((item) => {
      return item.name;
    }),
    date1904,
  };
}
