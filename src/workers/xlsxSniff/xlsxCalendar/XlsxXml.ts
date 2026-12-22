import { unzipSync } from "fflate";
import { Inflate } from "pako";
import { SaxesParser } from "saxes";
import type { UnzipFileInfo } from "fflate";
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
function parseXlsxXml({
  bytes,
  visitor,
  namespace = "worksheet",
}: {
  bytes: Uint8Array;
  visitor: {
    open?: (tag: SaxesTagNS, path: string[]) => void;
    text?: (value: string, path: string[]) => void;
    close?: (path: string[]) => void;
  };
  namespace?: "worksheet" | "relationships";
}): void {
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
function getXlsxAttributeFromTag({
  tag,
  name,
}: {
  tag: SaxesTagNS;
  name: string;
}): string | undefined {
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

function _centralDirectoryOffset(view: DataView): number {
  // The end record can carry a ZIP comment of up to 65,535 bytes.
  const min = Math.max(0, view.byteLength - 65557);
  for (let end = view.byteLength - 22; end >= min; end--) {
    if (view.getUint32(end, true) !== 0x06054b50) {
      continue;
    }
    if (end >= 20 && view.getUint32(end - 20, true) === 0x07064b50) {
      const zip64 = Number(view.getBigUint64(end - 12, true));
      if (view.getUint32(zip64, true) === 0x06064b50) {
        return Number(view.getBigUint64(zip64 + 48, true));
      }
    }
    return view.getUint32(end + 16, true);
  }
  throw new Error("Invalid workbook archive directory");
}

function _localHeaderOffset({
  view,
  entry,
}: {
  view: DataView;
  entry: number;
}): number {
  const offset = view.getUint32(entry + 42, true);
  if (offset !== 0xffffffff) {
    return offset;
  }
  const extra = entry + 46 + view.getUint16(entry + 28, true);
  const end = extra + view.getUint16(entry + 30, true);
  // ZIP64 stores only the values whose 32-bit fields contain the sentinel.
  const sizeFields =
    Number(view.getUint32(entry + 20, true) === 0xffffffff) +
    Number(view.getUint32(entry + 24, true) === 0xffffffff);
  for (let field = extra; field + 4 <= end;) {
    const length = view.getUint16(field + 2, true);
    if (view.getUint16(field, true) === 1 && length >= 8 * (sizeFields + 1)) {
      return Number(view.getBigUint64(field + 4 + 8 * sizeFields, true));
    }
    field += 4 + length;
  }
  throw new Error("Invalid workbook ZIP64 part offset");
}

type XlsxZipPart = {
  compressed: Uint8Array;
  originalSize: number;
  compression: number;
};

type CheckedPartOptions = {
  bytes: Uint8Array;
  view: DataView;
  current: number;
  directory: number;
  file: UnzipFileInfo;
};
function _checkedPart({
  bytes,
  view,
  current,
  directory,
  file,
}: CheckedPartOptions): XlsxZipPart {
  if (
    file.originalSize > MAX_PART_BYTES ||
    file.size > MAX_PART_BYTES ||
    (file.compression === 0 && file.size !== file.originalSize)
  ) {
    throw new Error("Invalid workbook XML part size");
  }
  const local = _localHeaderOffset({ view, entry: current });
  const start =
    local +
    30 +
    view.getUint16(local + 26, true) +
    view.getUint16(local + 28, true);
  if (
    view.getUint32(local, true) !== 0x04034b50 ||
    view.getUint16(local + 8, true) !== file.compression ||
    start + file.size > directory
  ) {
    throw new Error("Invalid workbook XML part location");
  }
  return {
    compressed: bytes.subarray(start, start + file.size),
    originalSize: file.originalSize,
    compression: file.compression,
  };
}

function _findPart({
  bytes,
  path,
}: {
  bytes: Uint8Array;
  path: string;
}): XlsxZipPart {
  const normalized = _normalizePartName(path);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const directory = _centralDirectoryOffset(view);
  let entry = directory;
  let matched: XlsxZipPart | undefined;
  // Use fflate's central directory metadata, but never inflate into its
  // declaration-sized output buffer. The directory identifies the exact
  // compressed range even for parts that use a trailing data descriptor.
  unzipSync(bytes, {
    filter: (file) => {
      const current = entry;
      entry +=
        46 +
        view.getUint16(entry + 28, true) +
        view.getUint16(entry + 30, true) +
        view.getUint16(entry + 32, true);
      if (_normalizePartName(file.name) !== normalized) {
        return false;
      }
      if (matched) {
        throw new Error("Duplicate workbook part");
      }
      matched = _checkedPart({ bytes, view, current, directory, file });
      return false;
    },
  });
  if (!matched) {
    throw new Error(`Missing workbook part: ${path}`);
  }
  return matched;
}

function _inflatePart({
  compressed,
  originalSize,
}: Pick<XlsxZipPart, "compressed" | "originalSize">): Uint8Array {
  const result = new Uint8Array(originalSize);
  let length = 0;
  const inflate = new Inflate({ raw: true, chunkSize: 16384 });
  // Pako exposes the zlib stream's input accounting, which its type
  // declarations omit. data_type's low six bits count buffered unused bits.
  const stream = (
    inflate as Inflate & {
      strm: { avail_in: number; data_type: number };
    }
  ).strm;
  let ended = false;
  inflate.onEnd = (status) => {
    ended = status === 0;
  };
  inflate.onData = (data) => {
    const chunk = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (length + chunk.length > result.length) {
      throw new Error("Invalid inflated workbook XML size");
    }
    result.set(chunk, length);
    length += chunk.length;
  };
  // Fixed input and output strides bound temporary decoder allocations.
  // oxlint-disable-next-line avandar/require-imperative-reason -- byte stride
  for (let offset = 0; offset < compressed.length; offset += 4096) {
    const end = Math.min(offset + 4096, compressed.length);
    const valid = inflate.push(
      compressed.subarray(offset, end),
      end === compressed.length,
    );
    if (
      !valid ||
      stream.avail_in !== 0 ||
      (ended && (end !== compressed.length || (stream.data_type & 63) >= 8))
    ) {
      throw new Error("Invalid deflated workbook XML stream");
    }
  }
  if (!ended || length !== originalSize) {
    throw new Error("Invalid inflated workbook XML size");
  }
  return result;
}

/** Inflates only the named package part within its verified size limit. */
function readXlsxPart({
  bytes,
  path,
}: {
  bytes: Uint8Array;
  path: string;
}): Uint8Array {
  const { compressed, originalSize, compression } = _findPart({ bytes, path });
  if (compression === 0) {
    return compressed;
  }
  if (compression !== 8) {
    throw new Error("Unsupported workbook part compression");
  }
  return _inflatePart({ compressed, originalSize });
}

/** Decodes Excel escaped characters once, after XML entity decoding. */
function makeDecodedExcelTextFromEscapedText(value: string): string {
  return value.replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => {
    return String.fromCharCode(parseInt(hex, 16));
  });
}

/**
 * OOXML package and XML helpers for workbook worksheets.
 *
 * Used by `readXlsxRows` and `readXlsxWorksheet`.
 */
export const XlsxXml = {
  /** Streams a bounded XML part through namespace-aware SAX events. */
  parseXlsxXml,

  /** Reads one attribute from a SAX tag. */
  getXlsxAttributeFromTag,

  /** Inflates one ZIP member from workbook bytes. */
  readXlsxPart,

  /** Decodes Excel escaped characters once, after XML entity decoding. */
  makeDecodedExcelTextFromEscapedText,
};
