import { Unzip, UnzipInflate, unzipSync } from "fflate";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";

/** How much of the file is unzipped at a time. */
const COMPRESSED_PIECE_BYTES = 8 * 1024;
const UNZIPPED_PIECE_BYTES = 64 * 1024;

type SheetInPackage = {
  bytes: Uint8Array;
  sheetPath: string;
};

function* _slicePiece(piece: Uint8Array): Generator<Uint8Array> {
  for (let offset = 0; offset < piece.length; offset += UNZIPPED_PIECE_BYTES) {
    yield piece.subarray(offset, offset + UNZIPPED_PIECE_BYTES);
  }
}

/**
 * Unzips a worksheet piece by piece, so memory stays flat.
 *
 * Programs that write a ZIP as a stream leave a part's size out of its header.
 * fflate then looks for a marker that file data can also contain by chance,
 * and throws or stops early there. Use `unzip` when that happens.
 */
function* stream({
  bytes,
  sheetPath,
}: Readonly<SheetInPackage>): Generator<Uint8Array> {
  const pieces: Uint8Array[] = [];
  let hasStarted = false;
  let hasEnded = false;
  const unzipper = new Unzip((file) => {
    if (file.name !== sheetPath) {
      return;
    }
    hasStarted = true;
    file.ondata = (error, piece, isFinal) => {
      if (error) {
        throw error;
      }
      pieces.push(piece);
      hasEnded = isFinal;
    };
    file.start();
  });
  unzipper.register(UnzipInflate);
  for (
    let offset = 0;
    offset < bytes.length && !hasEnded;
    offset += COMPRESSED_PIECE_BYTES
  ) {
    const end = offset + COMPRESSED_PIECE_BYTES;
    unzipper.push(bytes.subarray(offset, end), end >= bytes.length);
    for (const piece of pieces.splice(0)) {
      yield* _slicePiece(piece);
    }
  }
  if (!hasStarted) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
}

/** Unzips a whole worksheet at once, using the sizes in the ZIP directory. */
function* unzip({
  bytes,
  sheetPath,
}: Readonly<SheetInPackage>): Generator<Uint8Array> {
  const sheet = unzipSync(bytes, {
    filter: ({ name }) => {
      return name === sheetPath;
    },
  })[sheetPath];
  if (!sheet) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
  yield* _slicePiece(sheet);
}

/**
 * Reads the bytes of one worksheet out of a workbook file.
 *
 * Called only by `scanXlsxSheet`.
 */
export const XlsxSheetBytes = {
  /** Unzips a worksheet piece by piece, so memory stays flat. */
  stream,

  /** Unzips a whole worksheet at once, for files `stream` cannot read. */
  unzip,
};
