import * as XLSX from "xlsx";
import { readXlsxRows } from "./readXlsxRows";
import {
  parseXlsxXml,
  xlsxAttribute,
  readXlsxPart,
  decodeExcelText,
} from "./xlsxXml";

const DOCUMENT_REL = [
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  "http://purl.oclc.org/ooxml/officeDocument/relationships",
];

function _resolve({ base, target }: { base: string; target: string }): string {
  const parts = target.startsWith("/") ? [] : base.split("/").slice(0, -1);
  decodeURI(target)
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

type Relationship = { id: string; type: string; target: string };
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
  parseXlsxXml(
    readXlsxPart(bytes, path),
    {
      open: (tag, parents) => {
        if (
          parents.join("/") !== "Relationships/Relationship" ||
          xlsxAttribute(tag, "TargetMode") === "External"
        ) {
          return;
        }
        const id = xlsxAttribute(tag, "Id");
        const type = xlsxAttribute(tag, "Type");
        const target = xlsxAttribute(tag, "Target");
        if (
          !id ||
          !type ||
          !target ||
          relationships.some((item) => {
            return item.id === id;
          })
        ) {
          throw new Error("Invalid workbook relationship");
        }
        relationships.push({ id, type, target: _resolve({ base, target }) });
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
  return relationships.find((item) => {
    return DOCUMENT_REL.some((prefix) => {
      return item.type === `${prefix}/${type}`;
    });
  });
}

function _workbook(bytes: Uint8Array) {
  const root = _relationship({
    relationships: _relationships({ bytes, path: "_rels/.rels", base: "" }),
    type: "officeDocument",
  });
  if (!root) {
    throw new Error("Missing workbook relationship");
  }
  const workbookPath = root.target;
  const split = workbookPath.lastIndexOf("/");
  const rels = _relationships({
    bytes,
    path: `${workbookPath.slice(0, split + 1)}_rels/${workbookPath.slice(split + 1)}.rels`,
    base: workbookPath,
  });
  const sheets: Array<{ name: string; id: string }> = [];
  let date1904 = false;
  parseXlsxXml(readXlsxPart(bytes, workbookPath), {
    open: (tag, path) => {
      if (path.join("/") === "workbook/workbookPr") {
        date1904 = ["1", "true"].includes(xlsxAttribute(tag, "date1904") ?? "");
      }
      if (path.join("/") === "workbook/sheets/sheet") {
        const name = xlsxAttribute(tag, "name");
        const id = Object.values(tag.attributes).find((attribute) => {
          return (
            attribute.local === "id" && DOCUMENT_REL.includes(attribute.uri)
          );
        })?.value;
        if (
          !name ||
          !id ||
          sheets.some((sheet) => {
            return sheet.name === name;
          })
        ) {
          throw new Error("Invalid worksheet relationship");
        }
        sheets.push({ name, id });
      }
    },
  });
  return { sheets, date1904, rels };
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
  parseXlsxXml(readXlsxPart(bytes, path), {
    open: (_, parents) => {
      if (parents.join("/") === "sst/si") {
        value = "";
      }
      if (["sst/si/t", "sst/si/r/t"].includes(parents.join("/"))) {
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
        strings.push(value);
      }
    },
  });
  return strings;
}

function _numberFormats({
  bytes,
  path,
}: {
  bytes: Uint8Array;
  path: string | undefined;
}): string[] {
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
        formats.set(id, xlsxAttribute(tag, "formatCode") ?? "General");
      } else if (parents.join("/") === "styleSheet/cellXfs/xf") {
        styles.push(id);
      }
    },
  });
  return styles.map((id) => {
    return (
      formats.get(id) ??
      builtins[id] ??
      (id === 32 || id === 33
        ? "hh:mm:ss"
        : (id >= 27 && id <= 36) ||
            (id >= 50 && id <= 58) ||
            (id >= 71 && id <= 75)
          ? "m/d/yy"
          : id === 76 || id === 77
            ? "hh:mm:ss"
            : id === 78
              ? "yyyy-mm-dd hh:mm:ss"
              : id === 79 || id === 80 || id === 81
                ? "[h]:mm:ss"
                : (id >= 5 && id <= 8) || (id >= 59 && id <= 70)
                  ? "0.00"
                  : "General")
    );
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
  const strings = _sharedStrings({
    bytes,
    path: _relationship({ relationships: rels, type: "sharedStrings" })?.target,
  });
  const styles = _numberFormats({
    bytes,
    path: _relationship({ relationships: rels, type: "styles" })?.target,
  });
  return {
    ...readXlsxRows({
      bytes: readXlsxPart(bytes, relationship.target),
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
