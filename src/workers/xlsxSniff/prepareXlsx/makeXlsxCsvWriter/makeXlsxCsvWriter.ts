/**
 * Encodes normalized CSV in bounded chunks and enforces the total size.
 *
 * Called only by `prepareXlsx`.
 */
export function makeXlsxCsvWriter(maxBytes = 128 * 1024 * 1024): {
  append: (text: string) => void;
  finish: () => File;
} {
  const parts: Array<Uint8Array<ArrayBuffer>> = [];
  const encoder = new TextEncoder();
  const chunkSize = 16 * 1024;
  let chunk = "";
  let totalBytes = 0;
  const flush = (): void => {
    const part = encoder.encode(chunk);
    totalBytes += part.byteLength;
    if (totalBytes > maxBytes) {
      throw new Error("Worksheet CSV exceeds 128 MiB");
    }
    parts.push(part);
    chunk = "";
  };
  return {
    append(text: string): void {
      // A chunk holds at most 64 KiB of UTF-8 and preserves surrogate pairs.
      let offset = 0;
      // Offset advances by a variable stride to preserve Unicode boundaries.
      // oxlint-disable-next-line avandar/require-imperative-reason -- stride
      while (offset < text.length) {
        let limit = Math.min(text.length, offset + chunkSize - chunk.length);
        if (
          limit < text.length &&
          /[\uD800-\uDBFF]/u.test(text.charAt(limit - 1))
        ) {
          limit--;
        }
        chunk = `${chunk}${text.slice(offset, limit)}`;
        offset = limit;
        if (chunk.length >= chunkSize - 1) {
          flush();
        }
      }
    },
    finish(): File {
      if (chunk) {
        flush();
      }
      return new File(parts, "sheet.csv", { type: "text/csv" });
    },
  };
}
