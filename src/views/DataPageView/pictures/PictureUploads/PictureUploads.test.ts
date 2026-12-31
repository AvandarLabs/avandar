/** Covers the queue's ordering, replacement, retry and preview lifetime. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "@/utils/Logger";
import { createPictureUploads } from "./PictureUploads";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

const { upload, getCurrentSession } = vi.hoisted(() => {
  return {
    upload: vi.fn(),
    getCurrentSession: vi.fn(),
  };
});
vi.mock(
  "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient",
  () => {
    return { DataPagePictureClient: { upload } };
  },
);
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: { getCurrentSession },
  };
});
const page = "page" as DataPage.Id;
const stored = {
  status: "stored",
  fileId: "file.png",
  width: 1,
  height: 2,
} as const;
const first = new Blob(["first"]);
const second = new Blob(["second"]);

beforeEach(() => {
  vi.resetAllMocks();
  getCurrentSession.mockResolvedValue({ user: { id: "owner" } });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("PictureUploads", () => {
  it("logs the original session error and fails the queued upload before sending bytes", async () => {
    const error = new Error("Session lookup failed");
    const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
    getCurrentSession.mockRejectedValueOnce(error);
    const uploads = createPictureUploads();
    const onStored = vi.fn();
    try {
      uploads.start({ key: "a", file: first, dataPageId: page, onStored });
      await uploads.waitUntilIdle();
      expect(uploads.get("a")).toEqual({ status: "failed" });
      expect(upload).not.toHaveBeenCalled();
      expect(onStored).not.toHaveBeenCalled();
      expect(log.mock.calls[0]?.[0]).toBe(error);
    } finally {
      uploads.destroy();
    }
  });

  it("serializes uploads and keeps the initiating account for queued work", async () => {
    const pending = Promise.withResolvers<typeof stored>();
    upload.mockReturnValueOnce(pending.promise).mockResolvedValue(stored);
    const uploads = createPictureUploads();
    uploads.start({
      key: "a",
      file: first,
      dataPageId: page,
      onStored: vi.fn(),
    });
    uploads.start({
      key: "b",
      file: second,
      dataPageId: page,
      onStored: vi.fn(),
    });
    await vi.waitFor(() => {
      return expect(upload).toHaveBeenCalledTimes(1);
    });
    getCurrentSession.mockResolvedValue({ user: { id: "other" } });
    pending.resolve(stored);
    await uploads.waitUntilIdle();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1]?.[0]).toMatchObject({
      file: second,
      expectedAccountId: "owner",
    });
    uploads.destroy();
  });

  it("replaces an in-flight file and revokes both previews", async () => {
    const pending = Promise.withResolvers<typeof stored>();
    upload.mockReturnValueOnce(pending.promise).mockResolvedValue(stored);
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const uploads = createPictureUploads();
    const oldStored = vi.fn();
    const newStored = vi.fn();
    uploads.start({
      key: "a",
      file: first,
      dataPageId: page,
      onStored: oldStored,
    });
    await vi.waitFor(() => {
      return expect(upload).toHaveBeenCalledTimes(1);
    });
    const oldPreview = uploads.get("a");
    uploads.start({
      key: "a",
      file: second,
      dataPageId: page,
      onStored: newStored,
    });
    const newPreview = uploads.get("a");
    pending.resolve(stored);
    await uploads.waitUntilIdle();
    expect(oldStored).not.toHaveBeenCalled();
    expect(newStored).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith(
      oldPreview?.status === "working" ? oldPreview.previewAddress : "",
    );
    expect(revoke).toHaveBeenCalledWith(
      newPreview?.status === "working" ? newPreview.previewAddress : "",
    );
    uploads.destroy();
    revoke.mockRestore();
  });

  it("uses the opening account even if the current account has switched", async () => {
    getCurrentSession.mockResolvedValue({ user: { id: "other" } });
    upload.mockResolvedValue(stored);
    const uploads = createPictureUploads();
    uploads.start({
      key: "a",
      file: first,
      dataPageId: page,
      expectedAccountId: "owner" as User.Id,
      onStored: vi.fn(),
    });
    await uploads.waitUntilIdle();
    expect(upload.mock.calls[0]?.[0].expectedAccountId).toBe("owner");
  });

  it("settles idle when the stored callback throws", async () => {
    upload.mockResolvedValue(stored);
    const uploads = createPictureUploads();
    uploads.start({
      key: "a",
      file: first,
      dataPageId: page,
      onStored: () => {
        throw new Error("callback");
      },
    });
    await expect(
      Promise.race([
        uploads.waitUntilIdle().then(() => {
          return "idle";
        }),
        new Promise((resolve) => {
          return setTimeout(() => {
            return resolve("timed out");
          }, 50);
        }),
      ]),
    ).resolves.toBe("idle");
  });

  it("does not start an upload after destruction while account lookup is pending", async () => {
    const session = Promise.withResolvers<{ user: { id: string } }>();
    getCurrentSession.mockReturnValue(session.promise);
    const uploads = createPictureUploads();
    uploads.start({
      key: "a",
      file: first,
      dataPageId: page,
      onStored: vi.fn(),
    });
    await Promise.resolve();
    uploads.destroy();
    session.resolve({ user: { id: "owner" } });
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(upload).not.toHaveBeenCalled();
  });

  it("reports a refusal without counting it as working and retries the same file", async () => {
    upload
      .mockResolvedValueOnce({ status: "refused", reason: "wrong_type" })
      .mockResolvedValueOnce(stored);
    const uploads = createPictureUploads();
    const onStored = vi.fn();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored });
    await uploads.waitUntilIdle();
    expect(uploads.get("a")).toEqual({
      status: "refused",
      reason: "wrong_type",
    });
    expect(uploads.getWorkingCount()).toBe(0);
    uploads.tryAgain("a");
    await uploads.waitUntilIdle();
    expect(upload.mock.calls[1]?.[0].file).toBe(first);
    expect(onStored).toHaveBeenCalledOnce();
  });

  it("retries the same failed file and does not notify after destruction", async () => {
    const pending = Promise.withResolvers<typeof stored>();
    upload
      .mockRejectedValueOnce(new Error("offline"))
      .mockReturnValueOnce(pending.promise);
    const uploads = createPictureUploads();
    const onStored = vi.fn();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored });
    await uploads.waitUntilIdle();
    expect(uploads.get("a")).toEqual({ status: "failed" });
    uploads.tryAgain("a");
    await vi.waitFor(() => {
      return expect(upload).toHaveBeenCalledTimes(2);
    });
    expect(upload.mock.calls[1]?.[0].file).toBe(first);
    uploads.destroy();
    pending.resolve(stored);
    await Promise.resolve();
    expect(onStored).not.toHaveBeenCalled();
  });
});

it("discards an in-flight upload without affecting another key or its callback", async () => {
  const pending = Promise.withResolvers<typeof stored>();
  upload.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(stored);
  const revoke = vi.spyOn(URL, "revokeObjectURL");
  const uploads = createPictureUploads();
  const removed = vi.fn();
  const kept = vi.fn();
  const listener = vi.fn();
  uploads.subscribe(listener);
  uploads.start({ key: "a", file: first, dataPageId: page, onStored: removed });
  await vi.waitFor(() => {
    return expect(upload).toHaveBeenCalledTimes(1);
  });
  const preview = uploads.get("a");
  uploads.start({ key: "b", file: second, dataPageId: page, onStored: kept });
  const notified = listener.mock.calls.length;
  uploads.discard("a");
  expect(listener).toHaveBeenCalledTimes(notified + 1);
  expect(uploads.get("a")).toBeUndefined();
  expect(uploads.getWorkingCount()).toBe(1);
  expect(revoke).toHaveBeenCalledWith(
    preview?.status === "working" ? preview.previewAddress : "",
  );
  pending.resolve(stored);
  await uploads.waitUntilIdle();
  expect(removed).not.toHaveBeenCalled();
  expect(kept).toHaveBeenCalledOnce();
  uploads.destroy();
  revoke.mockRestore();
});

it("settles idle when the last pending upload is discarded and ignores its result", async () => {
  const pending = Promise.withResolvers<typeof stored>();
  upload.mockReturnValueOnce(pending.promise);
  const uploads = createPictureUploads();
  const onStored = vi.fn();
  uploads.start({ key: "a", file: first, dataPageId: page, onStored });
  await vi.waitFor(() => {
    return expect(upload).toHaveBeenCalledOnce();
  });
  const idle = uploads.waitUntilIdle();
  uploads.discard("a");
  await idle;
  expect(uploads.getWorkingCount()).toBe(0);
  pending.resolve(stored);
  await new Promise((resolve) => {
    return setTimeout(resolve, 0);
  });
  expect(onStored).not.toHaveBeenCalled();
  uploads.destroy();
});

it("includes every preparing file in the working count and settles idle on destruction", async () => {
  const uploads = createPictureUploads();
  const listener = vi.fn();
  uploads.subscribe(listener);
  const finishFirst = uploads.beginPreparation(2);
  const finishSecond = uploads.beginPreparation(1);
  const idle = vi.fn();
  const done = uploads.waitUntilIdle().then(idle);
  expect(uploads.getWorkingCount()).toBe(3);
  finishFirst();
  finishFirst();
  expect(uploads.getWorkingCount()).toBe(1);
  await Promise.resolve();
  expect(idle).not.toHaveBeenCalled();
  expect(listener).toHaveBeenCalledTimes(3);
  uploads.destroy();
  await done;
  expect(idle).toHaveBeenCalledOnce();
  expect(uploads.getWorkingCount()).toBe(0);
  finishSecond();
  expect(listener).toHaveBeenCalledTimes(4);
});

it.each([
  { status: "refused", reason: "wrong_type" },
  { status: "failed" },
] as const)("discards a $status entry and prevents retry", async (result) => {
  upload.mockResolvedValueOnce(result);
  const uploads = createPictureUploads();
  uploads.start({ key: "a", file: first, dataPageId: page, onStored: vi.fn() });
  await uploads.waitUntilIdle();
  uploads.discard("a");
  expect(uploads.get("a")).toBeUndefined();
  uploads.tryAgain("a");
  expect(upload).toHaveBeenCalledOnce();
  uploads.destroy();
});
