import { describe, expect, it } from "vitest";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";

describe("UploadsInProgress", () => {
  it("counts an upload until it succeeds", async () => {
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(
      new Promise<void>((resolve) => {
        finishUpload = resolve;
      }),
    );
    expect(UploadsInProgress.hasAny()).toBe(true);

    finishUpload();
    await upload;

    expect(UploadsInProgress.hasAny()).toBe(false);
  });

  it("stops counting an upload that fails, and passes the failure on", async () => {
    const upload = UploadsInProgress.track(
      Promise.reject(new Error("Upload failed.")),
    );

    await expect(upload).rejects.toThrow("Upload failed.");
    expect(UploadsInProgress.hasAny()).toBe(false);
  });
});
