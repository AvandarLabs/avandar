import * as XLSX from "xlsx";

type DenseRows = ReadonlyArray<
  ReadonlyArray<XLSX.CellObject | undefined> | undefined
>;

function _fileBytes({
  workbook,
  path,
}: {
  workbook: XLSX.WorkBook;
  path: string;
}): Uint8Array | undefined {
  const files = Reflect.get(workbook, "files");
  const entry = files?.[path];
  return entry?.content instanceof Uint8Array ? entry.content : undefined;
}

function _attribute({
  tag,
  name,
}: {
  tag: string;
  name: string;
}): string | undefined {
  return new RegExp(`(?:^|\\s)${name}\\s*=\\s*["']([^"']*)["']`).exec(tag)?.[1];
}

function _relationshipTarget({
  bytes,
  id,
}: {
  bytes: Uint8Array | undefined;
  id?: string;
}): string | undefined {
  if (!bytes) {
    return undefined;
  }
  const metadata = new TextDecoder().decode(bytes);
  return Array.from(metadata.matchAll(/<Relationship\s[^>]*>/g))
    .map((match) => {
      return match[0];
    })
    .find((tag) => {
      return id
        ? _attribute({ tag, name: "Id" }) === id
        : _attribute({ tag, name: "Type" })?.endsWith("/officeDocument");
    })
    ?.match(/\bTarget=["']([^"']+)["']/)?.[1];
}

function _resolvePath({
  base,
  target,
}: {
  base: string;
  target: string;
}): string {
  const parts = target.startsWith("/") ? [] : base.split("/").slice(0, -1);
  target.split("/").forEach((part) => {
    if (part === "..") {
      parts.pop();
    } else if (part && part !== ".") {
      parts.push(part);
    }
  });
  return parts.join("/");
}

function _sheetPart({
  workbook,
  sheet,
}: {
  workbook: XLSX.WorkBook;
  sheet: string;
}): Uint8Array | undefined {
  const root = _relationshipTarget({
    bytes: _fileBytes({ workbook, path: "_rels/.rels" }),
  });
  if (!root) {
    return undefined;
  }
  const workbookPath = _resolvePath({ base: "", target: root });
  const split = workbookPath.lastIndexOf("/");
  const relationshipPath = `${workbookPath.slice(0, split + 1)}_rels/${workbookPath.slice(split + 1)}.rels`;
  const sheetInfo = workbook.Workbook?.Sheets?.find((info) => {
    return info.name === sheet;
  });
  const id = sheetInfo && Reflect.get(sheetInfo, "id");
  if (typeof id !== "string") {
    return undefined;
  }
  const target = _relationshipTarget({
    bytes: _fileBytes({ workbook, path: relationshipPath }),
    id,
  });
  return target
    ? _fileBytes({
        workbook,
        path: _resolvePath({ base: workbookPath, target }),
      })
    : undefined;
}

type RestoreCellOptions = {
  decoder: TextDecoder;
  bytes: Uint8Array;
  start: number;
  stop: number;
  rows: DenseRows;
};

function _restoreCell({
  decoder,
  bytes,
  start,
  stop,
  rows,
}: RestoreCellOptions) {
  const tag = decoder.decode(bytes.subarray(start, stop));
  if (_attribute({ tag, name: "t" }) !== "d") {
    return;
  }
  const ref = _attribute({ tag, name: "r" });
  if (!ref) {
    return;
  }
  // Native ISO values and their v tags fit in a small bounded window.
  const literal = /^\s*<v[^>]*>([^<]+)<\/v>/.exec(
    decoder.decode(bytes.subarray(stop + 1, stop + 513)),
  )?.[1];
  if (!literal) {
    return;
  }
  const { r, c } = XLSX.utils.decode_cell(ref);
  const cell = rows[r]?.[c];
  if (cell) {
    cell.t = "d";
    cell.v = literal;
  }
}

/** Restores OOXML native date literals lost by SheetJS's numeric conversion. */
export function restoreXlsxNativeDates({
  workbook,
  sheet,
  rows,
}: {
  workbook: XLSX.WorkBook;
  sheet: string;
  rows: DenseRows;
}): void {
  const bytes = _sheetPart({ workbook, sheet });
  if (!bytes) {
    return;
  }
  const decoder = new TextDecoder();
  // Only decode candidate native cells. Searching raw XML bytes avoids a full
  // worksheet-sized UTF-16 allocation and does not retain a copy of the XML.
  let offset = 0;
  // oxlint-disable-next-line avandar/require-imperative-reason -- XML scan
  while (offset < bytes.length) {
    const start = bytes.indexOf(60, offset);
    if (start < 0) {
      break;
    }
    offset = start + 1;
    if (
      bytes[start + 1] !== 99 ||
      ![32, 9, 10, 13].includes(bytes[start + 2] ?? -1)
    ) {
      continue;
    }
    const stop = bytes.indexOf(62, start + 2);
    if (stop < 0) {
      break;
    }
    offset = stop + 1;
    if (stop - start > 4096) {
      continue;
    }
    _restoreCell({ decoder, bytes, start, stop, rows });
  }
}
