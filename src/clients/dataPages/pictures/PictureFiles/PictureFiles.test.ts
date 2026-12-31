/**
 * Covers the byte checks and browser redraw used to prepare data page pictures.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";
import { Logger } from "@/utils/Logger";

const PNG_HEADER = Uint8Array.of(
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
);
const JPEG_HEADER = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0);
const GIF_HEADER = new TextEncoder().encode("GIF89a");
const WEBP_HEADER = new TextEncoder().encode("RIFF\x24\x00\x00\x00WEBPVP8 ");
const OBJECT_URL = "blob:picture";

describe("PictureFiles.getType", () => {
  it.each([
    { format: "PNG", bytes: PNG_HEADER, type: "image/png" },
    { format: "JPEG", bytes: JPEG_HEADER, type: "image/jpeg" },
    { format: "WebP", bytes: WEBP_HEADER, type: "image/webp" },
  ])("identifies $format as $type from its signature", ({ bytes, type }) => {
    expect(PictureFiles.getType(bytes)).toBe(type);
  });

  it.each([
    { format: "GIF", bytes: GIF_HEADER },
    { format: "SVG", bytes: new TextEncoder().encode('<svg xmlns="http') },
    {
      format: "HEIC",
      bytes: new TextEncoder().encode("\x00\x00\x00\x18ftypheicheic"),
    },
    {
      format: "AVI",
      bytes: new TextEncoder().encode("RIFF\x24\x00\x00\x00AVI LIST"),
    },
    { format: "truncated PNG", bytes: PNG_HEADER.subarray(0, 4) },
    {
      format: "truncated WebP",
      bytes: new TextEncoder().encode("RIFF\x24\x00\x00\x00WEB"),
    },
    { format: "empty input", bytes: new Uint8Array() },
  ])("returns no picture type for $format", ({ bytes }) => {
    expect(PictureFiles.getType(bytes)).toBeUndefined();
  });
});

describe("PictureFiles.makeStoredSizeFromOriginalSize", () => {
  it.each([
    { width: 4000, height: 3000, storedWidth: 2000, storedHeight: 1500 },
    { width: 40, height: 40, storedWidth: 40, storedHeight: 40 },
    { width: 6000, height: 1, storedWidth: 2000, storedHeight: 1 },
    { width: 2000, height: 3000, storedWidth: 1333, storedHeight: 2000 },
  ])(
    "fits $width by $height to $storedWidth by $storedHeight",
    ({ width, height, storedWidth, storedHeight }) => {
      expect(
        PictureFiles.makeStoredSizeFromOriginalSize({ width, height }),
      ).toEqual({
        width: storedWidth,
        height: storedHeight,
      });
    },
  );
});

describe("PictureFiles.prepare", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("refuses a GIF declared as JPEG before decoding", async () => {
    const { image, createObjectURL } = _mockPictureBrowser();
    const file = new File([GIF_HEADER], "picture.jpg", { type: "image/jpeg" });

    expect(await PictureFiles.prepare(file)).toEqual({
      status: "refused",
      reason: "wrong_type",
    });
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(image.decode).not.toHaveBeenCalled();
  });

  it("gives the decoder the complete PNG as image/png when the file declares SVG", async () => {
    const { canvas, createObjectURL } = _mockPictureBrowser();
    const file = new Blob([PNG_HEADER, "the rest of the picture"], {
      type: "image/svg+xml",
    });
    const redrawn = new Blob(["redrawn"], { type: "image/png" });
    canvas.toBlob.mockImplementationOnce((callback) => {
      return callback(redrawn);
    });

    await PictureFiles.prepare(file);

    const [decodeBlob] = createObjectURL.mock.lastCall ?? [];
    if (!(decodeBlob instanceof Blob)) {
      throw new Error(
        "Expected the decoder object URL to be created from a Blob",
      );
    }
    expect(decodeBlob.type).toBe("image/png");
    const decodeBytes = new Uint8Array(await decodeBlob.arrayBuffer());
    expect(decodeBytes).toEqual(new Uint8Array(await file.arrayBuffer()));
  });

  it("refuses a 51 MiB picture before reading or decoding it", async () => {
    const { image, createObjectURL } = _mockPictureBrowser();
    const file = new Blob([PNG_HEADER]);
    vi.spyOn(file, "size", "get").mockReturnValue(51 * 1024 * 1024);
    const readHeader = vi.spyOn(file, "slice");

    expect(await PictureFiles.prepare(file)).toEqual({
      status: "refused",
      reason: "too_large",
    });
    expect(readHeader).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(image.decode).not.toHaveBeenCalled();
  });

  it("logs the original header read error when refusing an unreadable picture", async () => {
    const error = new Error("Read failed");
    const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
    const file = new Blob([PNG_HEADER]);
    const header = new Blob([PNG_HEADER]);
    vi.spyOn(file, "slice").mockReturnValue(header);
    vi.spyOn(header, "arrayBuffer").mockRejectedValue(error);

    expect(await PictureFiles.prepare(file)).toEqual({
      status: "refused",
      reason: "unreadable",
    });
    expect(log.mock.calls[0]?.[0]).toBe(error);
  });

  it("refuses a picture as unreadable and releases its URL when decoding fails", async () => {
    const { image, revokeObjectURL } = _mockPictureBrowser();
    image.decode.mockRejectedValue(new Error("Decode failed"));

    expect(await PictureFiles.prepare(new Blob([PNG_HEADER]))).toEqual({
      status: "refused",
      reason: "unreadable",
    });
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(OBJECT_URL);
  });

  it("returns fresh pixels at the original size for a small picture", async () => {
    const { canvas, context, image, revokeObjectURL } = _mockPictureBrowser();
    const chosen = new Blob([PNG_HEADER]);
    const redrawn = new Blob(["redrawn"], { type: "image/png" });
    canvas.toBlob.mockImplementationOnce((callback) => {
      return callback(redrawn);
    });

    const result = await PictureFiles.prepare(chosen);

    expect(result).toEqual({
      status: "ready",
      picture: { blob: redrawn, type: "image/png", width: 40, height: 30 },
    });
    expect(result.status === "ready" && result.picture.blob).toBe(redrawn);
    expect(context.drawImage).toHaveBeenCalledExactlyOnceWith(
      image,
      0,
      0,
      40,
      30,
    );
    expect(canvas).toMatchObject({ width: 40, height: 30 });
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(OBJECT_URL);
  });

  it("uses WebP at quality 0.85 when the PNG encoder exceeds 10 MiB", async () => {
    const { canvas } = _mockPictureBrowser();
    const tooBig = new Blob(["large"], { type: "image/png" });
    vi.spyOn(tooBig, "size", "get").mockReturnValue(10 * 1024 * 1024 + 1);
    const webp = new Blob(["small"], { type: "image/webp" });
    canvas.toBlob
      .mockImplementationOnce((callback) => {
        return callback(tooBig);
      })
      .mockImplementationOnce((callback) => {
        return callback(webp);
      });

    expect(await PictureFiles.prepare(new Blob([PNG_HEADER]))).toEqual({
      status: "ready",
      picture: { blob: webp, type: "image/webp", width: 40, height: 30 },
    });
    expect(canvas.toBlob).toHaveBeenNthCalledWith(
      1,
      expect.any(Function),
      "image/png",
      undefined,
    );
    expect(canvas.toBlob).toHaveBeenNthCalledWith(
      2,
      expect.any(Function),
      "image/webp",
      0.85,
    );
  });

  it("reports the actual PNG output when the browser falls back from WebP", async () => {
    const { canvas } = _mockPictureBrowser();
    const png = new Blob(["redrawn"], { type: "image/png" });
    vi.spyOn(png, "size", "get").mockReturnValue(10 * 1024 * 1024);
    canvas.toBlob.mockImplementationOnce((callback) => {
      return callback(png);
    });

    expect(await PictureFiles.prepare(new Blob([WEBP_HEADER]))).toEqual({
      status: "ready",
      picture: { blob: png, type: "image/png", width: 40, height: 30 },
    });
    expect(canvas.toBlob).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      "image/webp",
      0.85,
    );
  });

  it("places white behind the drawn pixels before the JPEG fallback", async () => {
    const { canvas, context, image } = _mockPictureBrowser();
    const jpeg = new Blob(["redrawn"], { type: "image/jpeg" });
    canvas.toBlob
      .mockImplementationOnce((callback) => {
        return callback(null);
      })
      .mockImplementationOnce((callback) => {
        return callback(null);
      })
      .mockImplementationOnce((callback) => {
        expect(context.fillStyle).toBe("white");
        expect(context.globalCompositeOperation).toBe("destination-over");
        expect(context.fillRect).toHaveBeenCalledExactlyOnceWith(0, 0, 40, 30);
        callback(jpeg);
      });

    expect(await PictureFiles.prepare(new Blob([PNG_HEADER]))).toEqual({
      status: "ready",
      picture: { blob: jpeg, type: "image/jpeg", width: 40, height: 30 },
    });
    expect(context.drawImage).toHaveBeenCalledExactlyOnceWith(
      image,
      0,
      0,
      40,
      30,
    );
    expect(canvas.toBlob).toHaveBeenNthCalledWith(
      3,
      expect.any(Function),
      "image/jpeg",
      0.85,
    );
  });

  it("refuses a picture and releases its URL if every encoding is unusable", async () => {
    const { canvas, revokeObjectURL } = _mockPictureBrowser();
    const unsupported = new Blob(["encoded"], { type: "image/gif" });
    const tooBig = new Blob(["large"], { type: "image/jpeg" });
    vi.spyOn(tooBig, "size", "get").mockReturnValue(10 * 1024 * 1024 + 1);
    canvas.toBlob
      .mockImplementationOnce((callback) => {
        return callback(unsupported);
      })
      .mockImplementationOnce((callback) => {
        return callback(null);
      })
      .mockImplementationOnce((callback) => {
        return callback(tooBig);
      });

    expect(await PictureFiles.prepare(new Blob([PNG_HEADER]))).toEqual({
      status: "refused",
      reason: "unreadable",
    });
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(OBJECT_URL);
  });

  it("refuses a decoded picture with an empty side", async () => {
    const { canvas, image, revokeObjectURL } = _mockPictureBrowser();
    image.naturalWidth = 6000;
    image.naturalHeight = 0;

    expect(await PictureFiles.prepare(new Blob([PNG_HEADER]))).toEqual({
      status: "refused",
      reason: "unreadable",
    });
    expect(canvas.toBlob).not.toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(OBJECT_URL);
  });
});

function _mockPictureBrowser() {
  const image = {
    decode: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    naturalWidth: 40,
    naturalHeight: 30,
  };
  const context = {
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    fillStyle: "",
    globalCompositeOperation: "",
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => {
      return context;
    }),
    toBlob: vi.fn<HTMLCanvasElement["toBlob"]>((callback) => {
      return callback(null);
    }),
  };
  vi.stubGlobal("Image", function () {
    return image;
  });
  vi.stubGlobal("document", {
    createElement: vi.fn(() => {
      return canvas;
    }),
  });
  const createObjectURL = vi
    .spyOn(URL, "createObjectURL")
    .mockReturnValue(OBJECT_URL);
  const revokeObjectURL = vi
    .spyOn(URL, "revokeObjectURL")
    .mockImplementation(() => {});
  return { canvas, context, image, createObjectURL, revokeObjectURL };
}
