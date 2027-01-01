import type { Page } from "@playwright/test";

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const EXIF_PREFIX = Buffer.from("Exif\0\0", "latin1");
const GPS_IFD_POINTER_TAG = 0x8825;
const TIFF_IFD_ENTRY_BYTES = 12;

function _hasTiffGpsPointer(tiff: Buffer): boolean {
  const signature = tiff.toString("latin1", 0, 4);
  if (tiff.length < 8 || (signature !== "II*\0" && signature !== "MM\0*")) {
    return false;
  }
  const littleEndian = signature === "II*\0";
  const readUInt16 = (offset: number) => {
    return littleEndian ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset);
  };
  const directory = littleEndian ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  const firstEntry = directory + 2;
  if (directory < 8 || firstEntry > tiff.length) {
    return false;
  }
  const count = Math.min(
    readUInt16(directory),
    Math.floor((tiff.length - firstEntry) / TIFF_IFD_ENTRY_BYTES),
  );
  return Array.from({ length: count }, (_, index) => {
    return firstEntry + index * TIFF_IFD_ENTRY_BYTES;
  }).some((offset) => {
    return readUInt16(offset) === GPS_IFD_POINTER_TAG;
  });
}

function _hasJpegExifGpsTag(jpeg: Buffer): boolean {
  let offset = 2;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Each JPEG segment length determines which marker follows it. */
  while (offset + 4 <= jpeg.length && jpeg[offset] === 0xff) {
    const marker = jpeg[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      break;
    }
    const length = jpeg.readUInt16BE(offset + 2);
    const nextOffset = offset + 2 + length;
    if (length < 2 || nextOffset > jpeg.length) {
      break;
    }
    const body = jpeg.subarray(offset + 4, nextOffset);
    if (
      marker === 0xe1 &&
      body.subarray(0, EXIF_PREFIX.length).equals(EXIF_PREFIX) &&
      _hasTiffGpsPointer(body.subarray(EXIF_PREFIX.length))
    ) {
      return true;
    }
    offset = nextOffset;
  }
  return false;
}

function _hasChunkExifGpsTag({
  picture,
  format,
}: Readonly<{ picture: Buffer; format: "png" | "webp" }>): boolean {
  const isPng = format === "png";
  let offset = isPng ? PNG_SIGNATURE.length : 12;
  const end = isPng
    ? picture.length
    : Math.min(picture.length, 8 + picture.readUInt32LE(4));
  const chunkOverhead = isPng ? 12 : 8;
  const exifType = isPng ? "eXIf" : "EXIF";
  // Each chunk length determines the next chunk offset.
  while (offset + chunkOverhead <= end) {
    const typeOffset = isPng ? offset + 4 : offset;
    const type = picture.toString("latin1", typeOffset, typeOffset + 4);
    if (isPng && type === "IEND") {
      break;
    }
    const length = isPng
      ? picture.readUInt32BE(offset)
      : picture.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = bodyStart + length;
    // PNG appends a CRC. RIFF pads odd-length payloads.
    const nextOffset = bodyEnd + (isPng ? 4 : length % 2);
    if (nextOffset > end) {
      break;
    }
    if (type === exifType) {
      const body = picture.subarray(bodyStart, bodyEnd);
      const tiff = body.subarray(0, EXIF_PREFIX.length).equals(EXIF_PREFIX)
        ? body.subarray(EXIF_PREFIX.length)
        : body;
      if (_hasTiffGpsPointer(tiff)) {
        return true;
      }
    }
    offset = nextOffset;
  }
  return false;
}

function _addPhoneDetails(jpeg: Buffer): Buffer {
  const model = "TestPhone 9\0";
  const mainList = 8;
  const modelAt = mainList + 2 + 3 * 12 + 4;
  const positionList = modelAt + model.length;
  const latitudeAt = positionList + 2 + 2 * 12 + 4;
  const tiff = Buffer.alloc(latitudeAt + 24);
  const writeEntry = ({
    at,
    entry: [tag, type, count, value],
  }: Readonly<{
    at: number;
    entry: readonly [number, number, number, number];
  }>): void => {
    tiff.writeUInt16LE(tag, at);
    tiff.writeUInt16LE(type, at + 2);
    tiff.writeUInt32LE(count, at + 4);
    tiff.writeUInt32LE(value, at + 8);
  };
  tiff.write("II*\0", 0, "latin1");
  tiff.writeUInt32LE(mainList, 4);
  tiff.writeUInt16LE(3, mainList);
  writeEntry({ at: mainList + 2, entry: [0x0110, 2, model.length, modelAt] });
  writeEntry({ at: mainList + 14, entry: [0x0112, 3, 1, 6] });
  writeEntry({
    at: mainList + 26,
    entry: [GPS_IFD_POINTER_TAG, 4, 1, positionList],
  });
  tiff.write(model, modelAt, "latin1");
  tiff.writeUInt16LE(2, positionList);
  writeEntry({ at: positionList + 2, entry: [1, 2, 2, "N".charCodeAt(0)] });
  writeEntry({ at: positionList + 14, entry: [2, 5, 3, latitudeAt] });
  [37, 1, 46, 1, 30, 1].forEach((value, index) => {
    tiff.writeUInt32LE(value, latitudeAt + index * 4);
  });
  const body = Buffer.concat([EXIF_PREFIX, tiff]);
  const header = Buffer.alloc(4);
  header.writeUInt16BE(0xffe1, 0);
  header.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), header, body, jpeg.subarray(2)]);
}

/**
 * Gives upload tests a landscape phone JPEG with a rotated, private original.
 */
export async function makePhonePhoto(page: Page): Promise<Buffer> {
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3000;
    canvas.height = 2000;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not draw a test photo");
    }
    context.fillStyle = "red";
    context.fillRect(0, 0, 1500, 2000);
    context.fillStyle = "blue";
    context.fillRect(1500, 0, 1500, 2000);
    return canvas.toDataURL("image/jpeg").split(",", 2)[1]!;
  });
  return _addPhoneDetails(Buffer.from(jpeg, "base64"));
}

/** Checks the source and stored pictures for a GPS pointer in their EXIF. */
export function hasPictureExifGpsTag(picture: Buffer): boolean {
  if (picture[0] === 0xff && picture[1] === 0xd8) {
    return _hasJpegExifGpsTag(picture);
  }
  if (picture.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return _hasChunkExifGpsTag({ picture, format: "png" });
  }
  if (
    picture.toString("latin1", 0, 4) === "RIFF" &&
    picture.toString("latin1", 8, 12) === "WEBP"
  ) {
    return _hasChunkExifGpsTag({ picture, format: "webp" });
  }
  throw new Error("Expected a stored JPEG, PNG, or WebP picture");
}
