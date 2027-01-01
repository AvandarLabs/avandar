import { objectKeys } from "@avandar/utils";
import {
  DataPagePictures,
  type PictureFileType,
} from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { Logger } from "@/utils/Logger";

/**
 * A redrawn picture and the details used to name and display it after upload.
 */
export type ReadyPicture = {
  blob: Blob;
  type: PictureFileType;
  width: number;
  height: number;
};

/** Why a chosen file could not be made ready for a data page. */
export type PictureRefusal = "wrong_type" | "too_large" | "unreadable";

const MAX_CHOSEN_BYTES = 50 * 1024 * 1024;
const JPEG_AND_WEBP_QUALITY = 0.85;
const SIGNATURES_BY_TYPE = {
  "image/png": [
    { offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  ],
  "image/jpeg": [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  "image/webp": [
    { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF
    { offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] }, // WEBP
  ],
} as const satisfies Record<
  PictureFileType,
  ReadonlyArray<{ offset: number; bytes: readonly number[] }>
>;

function _getType(bytes: Uint8Array): PictureFileType | undefined {
  return objectKeys(SIGNATURES_BY_TYPE).find((type) => {
    return SIGNATURES_BY_TYPE[type].every(({ offset, bytes: signature }) => {
      return signature.every((byte, index) => {
        return bytes[offset + index] === byte;
      });
    });
  });
}

function _makeStoredSizeFromOriginalSize(size: {
  width: number;
  height: number;
}): {
  width: number;
  height: number;
} {
  const { width, height } = size;
  const scale = DataPagePictures.MAX_SIDE / Math.max(width, height);
  if (scale >= 1) {
    return { width, height };
  }
  const scaleSide = (side: number) => {
    return side === 0 ? 0 : Math.max(1, Math.round(side * scale));
  };
  return { width: scaleSide(width), height: scaleSide(height) };
}

function _isPictureType(value: string): value is PictureFileType {
  return Object.hasOwn(SIGNATURES_BY_TYPE, value);
}

async function _encodeCanvas(options: {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  type: PictureFileType;
  size: { width: number; height: number };
}): Promise<ReadyPicture | undefined> {
  const { canvas, context, type, size } = options;
  const { width, height } = size;
  // Browsers without a WebP encoder write PNG instead. JPEG comes last
  // because it removes transparency.
  for (const wantedType of [type, "image/webp", "image/jpeg"] as const) {
    if (wantedType === "image/jpeg" && type !== "image/jpeg") {
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "white";
      context.fillRect(0, 0, width, height);
    }
    const quality =
      wantedType === "image/png" ? undefined : JPEG_AND_WEBP_QUALITY;
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, wantedType, quality);
    });
    if (
      blob !== null &&
      _isPictureType(blob.type) &&
      blob.size <= DataPagePictures.MAX_STORED_BYTES
    ) {
      return { blob, type: blob.type, width, height };
    }
  }
  return undefined;
}

async function _drawAgain(options: {
  file: Blob;
  type: PictureFileType;
}): Promise<ReadyPicture | undefined> {
  const { file, type } = options;
  // The blob URL's MIME type controls which decoder the browser uses.
  const address = URL.createObjectURL(file.slice(0, file.size, type));
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const size = _makeStoredSizeFromOriginalSize({
      width: image.naturalWidth,
      height: image.naturalHeight,
    });
    const { width, height } = size;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (context === null || width === 0 || height === 0) {
      return undefined;
    }

    // The browser orients the decoded photo. A fresh encoding of its pixels
    // leaves behind the chosen file's location, camera and other metadata.
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);

    return await _encodeCanvas({ canvas, context, type, size });
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Prepares selected or pasted pictures for data page storage. */
export const PictureFiles = {
  /** Identifies a supported picture format from its opening bytes. */
  getType: _getType,

  /** Fits a picture inside the storage dimensions without scaling it up. */
  makeStoredSizeFromOriginalSize: _makeStoredSizeFromOriginalSize,

  /**
   * Returns a newly encoded picture for upload or the reason it was refused.
   */
  prepare: async (
    file: Blob,
  ): Promise<
    | { status: "ready"; picture: ReadyPicture }
    | { status: "refused"; reason: PictureRefusal }
  > => {
    if (file.size > MAX_CHOSEN_BYTES) {
      return { status: "refused", reason: "too_large" };
    }
    try {
      const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const type = _getType(bytes);
      if (type === undefined) {
        return { status: "refused", reason: "wrong_type" };
      }
      const picture = await _drawAgain({ file, type });
      if (picture !== undefined) {
        return { status: "ready", picture };
      }
    } catch (error) {
      Logger.error(error, { devMsg: "A picture could not be prepared" });
      return { status: "refused", reason: "unreadable" };
    }
    return { status: "refused", reason: "unreadable" };
  },
};
