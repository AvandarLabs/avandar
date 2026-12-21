import { unzipSync } from "fflate";
import { SaxesParser } from "saxes";
import type { SaxesTagNS } from "saxes";

const MAIN = [
  "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  "http://purl.oclc.org/ooxml/spreadsheetml/main",
];
const PACKAGE_REL =
  "http://schemas.openxmlformats.org/package/2006/relationships";
const MAX_PART_BYTES = 128 * 1024 * 1024;

function _writeXmlBytes({
  parser,
  bytes,
}: {
  parser: SaxesParser<{ xmlns: true }>;
  bytes: Uint8Array;
}): void {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? "utf-16le"
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? "utf-16be"
        : "utf-8";
  const decoder = new TextDecoder(encoding, { fatal: true });
  // oxlint-disable-next-line avandar/require-imperative-reason -- byte stride
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    parser.write(
      decoder.decode(bytes.subarray(offset, offset + 16384), { stream: true }),
    );
  }
  parser.write(decoder.decode()).close();
}

/** Streams a bounded XML part through namespace-aware SAX events. */
export function parseXlsxXml(
  bytes: Uint8Array,
  visitor: {
    open?: (tag: SaxesTagNS, path: string[]) => void;
    text?: (value: string, path: string[]) => void;
    close?: (path: string[]) => void;
  },
  namespace: "worksheet" | "relationships" = "worksheet",
): void {
  const parser = new SaxesParser({ xmlns: true });
  const path: string[] = [];
  parser.on("doctype", () => {
    throw new Error("Unexpected OOXML document type");
  });
  parser.on("opentag", (tag) => {
    if (path.length >= 64) {
      throw new Error("Workbook XML is nested too deeply");
    }
    path.push(
      (
        namespace === "relationships"
          ? tag.uri === PACKAGE_REL
          : MAIN.includes(tag.uri)
      )
        ? tag.local
        : "",
    );
    visitor.open?.(tag, path);
  });
  parser.on("text", (value) => {
    visitor.text?.(value, path);
  });
  parser.on("cdata", (value) => {
    visitor.text?.(value, path);
  });
  parser.on("closetag", () => {
    visitor.close?.(path);
    path.pop();
  });
  _writeXmlBytes({ parser, bytes });
}

/** Reads an unqualified XML attribute. */
export function xlsxAttribute(
  tag: SaxesTagNS,
  name: string,
): string | undefined {
  return tag.attributes[name]?.value;
}

function _normalizePartName(name: string): string {
  return name
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .replace(/[A-Z]/g, (letter) => {
      return letter.toLowerCase();
    });
}

/** Inflates only the named package part. */
export function readXlsxPart(bytes: Uint8Array, path: string): Uint8Array {
  const normalized = _normalizePartName(path);
  let matched: { name: string; size: number } | undefined;
  const files = unzipSync(bytes, {
    filter: (file) => {
      if (_normalizePartName(file.name) !== normalized) {
        return false;
      }
      if (matched) {
        throw new Error("Duplicate workbook part");
      }
      if (
        file.originalSize > MAX_PART_BYTES ||
        file.size > MAX_PART_BYTES ||
        (file.compression === 0 && file.size !== file.originalSize)
      ) {
        throw new Error("Invalid workbook XML part size");
      }
      matched = { name: file.name, size: file.originalSize };
      return true;
    },
  });
  if (!matched) {
    throw new Error(`Missing workbook part: ${path}`);
  }
  const result = files[matched.name];
  if (
    !result ||
    result.length !== matched.size ||
    result.length > MAX_PART_BYTES
  ) {
    throw new Error("Invalid inflated workbook XML size");
  }
  return result;
}

/** Decodes Excel escaped characters once, after XML entity decoding. */
export function decodeExcelText(value: string): string {
  return value.replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => {
    return String.fromCharCode(parseInt(hex, 16));
  });
}
