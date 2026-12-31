import type { Page } from "@playwright/test";

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function _hasPngExif(png: Buffer): boolean {
  let offset = PNG_SIGNATURE.length;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     The current PNG chunk length determines the next chunk offset. */
  while (offset + 12 <= png.length) {
    if (png.toString("ascii", offset + 4, offset + 8) === "eXIf") {
      return true;
    }
    // The length excludes the four-byte length, type, and CRC fields.
    offset += 12 + png.readUInt32BE(offset);
  }
  return false;
}

function _hasWebpExif(webp: Buffer): boolean {
  let offset = 12;
  const end = Math.min(webp.length, 8 + webp.readUInt32LE(4));
  while (offset + 8 <= end) {
    if (webp.toString("ascii", offset, offset + 4) === "EXIF") {
      return true;
    }
    const length = webp.readUInt32LE(offset + 4);
    // RIFF pads odd-length payloads to the next even offset.
    offset += 8 + length + (length % 2);
  }
  return false;
}

function _hasJpegExif({
  jpeg,
  matches,
}: Readonly<{ jpeg: Buffer; matches: (tiff: Buffer) => boolean }>): boolean {
  let offset = 2;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Each JPEG segment length determines which marker follows it. */
  while (offset + 4 <= jpeg.length && jpeg[offset] === 0xff) {
    const marker = jpeg[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      break;
    }
    const length = jpeg.readUInt16BE(offset + 2);
    if (length < 2) {
      break;
    }
    const nextOffset = offset + 2 + length;
    const body = jpeg.subarray(offset + 4, nextOffset);
    if (
      marker === 0xe1 &&
      body.subarray(0, 6).toString("latin1") === "Exif\0\0" &&
      matches(body.subarray(6))
    ) {
      return true;
    }
    offset = nextOffset;
  }
  return false;
}

function _hasTiffGpsPointer(tiff: Buffer): boolean {
  const order = tiff.subarray(0, 2).toString("latin1");
  if (tiff.length < 8 || (order !== "II" && order !== "MM")) {
    return false;
  }
  const readTag = (offset: number) => {
    return order === "II"
      ? tiff.readUInt16LE(offset)
      : tiff.readUInt16BE(offset);
  };
  const directory =
    order === "II" ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  if (directory + 2 > tiff.length) {
    return false;
  }
  const count = readTag(directory);
  return Array.from({ length: count }, (_, index) => {
    return directory + 2 + index * 12;
  }).some((offset) => {
    return offset + 12 <= tiff.length && readTag(offset) === 0x8825;
  });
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
  writeEntry({ at: mainList + 26, entry: [0x8825, 4, 1, positionList] });
  tiff.write(model, modelAt, "latin1");
  tiff.writeUInt16LE(2, positionList);
  writeEntry({ at: positionList + 2, entry: [1, 2, 2, "N".charCodeAt(0)] });
  writeEntry({ at: positionList + 14, entry: [2, 5, 3, latitudeAt] });
  [37, 1, 46, 1, 30, 1].forEach((value, index) => {
    tiff.writeUInt32LE(value, latitudeAt + index * 4);
  });
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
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

/** Checks JPEG EXIF directories for a GPS pointer when comparing uploads. */
export function hasJpegExifGpsTag(jpeg: Buffer): boolean {
  return _hasJpegExif({ jpeg, matches: _hasTiffGpsPointer });
}

/** Checks whether the stored picture carries an EXIF block in its container. */
export function hasPictureExif(picture: Buffer): boolean {
  if (picture[0] === 0xff && picture[1] === 0xd8) {
    return _hasJpegExif({
      jpeg: picture,
      matches: () => {
        return true;
      },
    });
  }
  if (picture.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return _hasPngExif(picture);
  }
  if (
    picture.toString("ascii", 0, 4) === "RIFF" &&
    picture.toString("ascii", 8, 12) === "WEBP"
  ) {
    return _hasWebpExif(picture);
  }
  throw new Error("Expected a stored JPEG, PNG, or WebP picture");
}
