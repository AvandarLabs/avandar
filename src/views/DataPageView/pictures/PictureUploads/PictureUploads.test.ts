/** Covers the queue's ordering, replacement, retry and preview lifetime. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPictureUploads } from "./PictureUploads";
import type { User } from "$/models/User/User";
import type { DataPage } from "$/models/DataPage/DataPage";

const { upload, getCurrentSession } = vi.hoisted(() => ({ upload: vi.fn(), getCurrentSession: vi.fn() }));
vi.mock("@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient", () => ({ DataPagePictureClient: { upload } }));
vi.mock("@/clients/AuthClient/AuthClient", () => ({ AuthClient: { getCurrentSession } }));
const page = "page" as DataPage.Id;
const stored = { status: "stored", fileId: "file.png", width: 1, height: 2 } as const;
const first = new Blob(["first"]);
const second = new Blob(["second"]);

beforeEach(() => { vi.resetAllMocks(); getCurrentSession.mockResolvedValue({ user: { id: "owner" } }); });

describe("PictureUploads", () => {
  it("serializes uploads and keeps the initiating account for queued work", async () => {
    const pending = Promise.withResolvers<typeof stored>();
    upload.mockReturnValueOnce(pending.promise).mockResolvedValue(stored);
    const uploads = createPictureUploads();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored: vi.fn() });
    uploads.start({ key: "b", file: second, dataPageId: page, onStored: vi.fn() });
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    getCurrentSession.mockResolvedValue({ user: { id: "other" } });
    pending.resolve(stored);
    await uploads.waitUntilIdle();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1]?.[0]).toMatchObject({ file: second, expectedAccountId: "owner" });
    uploads.destroy();
  });

  it("replaces an in-flight file and revokes both previews", async () => {
    const pending = Promise.withResolvers<typeof stored>();
    upload.mockReturnValueOnce(pending.promise).mockResolvedValue(stored);
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const uploads = createPictureUploads();
    const oldStored = vi.fn(); const newStored = vi.fn();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored: oldStored });
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    const oldPreview = uploads.get("a");
    uploads.start({ key: "a", file: second, dataPageId: page, onStored: newStored });
    const newPreview = uploads.get("a");
    pending.resolve(stored); await uploads.waitUntilIdle();
    expect(oldStored).not.toHaveBeenCalled(); expect(newStored).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith(oldPreview?.status === "working" ? oldPreview.previewAddress : "");
    expect(revoke).toHaveBeenCalledWith(newPreview?.status === "working" ? newPreview.previewAddress : "");
    uploads.destroy(); revoke.mockRestore();
  });

  it("uses the opening account even if the current account has switched", async () => {
    getCurrentSession.mockResolvedValue({ user: { id: "other" } });
    upload.mockResolvedValue(stored);
    const uploads = createPictureUploads();
    uploads.start({ key: "a", file: first, dataPageId: page, expectedAccountId: "owner" as User.Id, onStored: vi.fn() });
    await uploads.waitUntilIdle();
    expect(upload.mock.calls[0]?.[0].expectedAccountId).toBe("owner");
  });

  it("settles idle when the stored callback throws", async () => {
    upload.mockResolvedValue(stored);
    const uploads = createPictureUploads();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored: () => { throw new Error("callback"); } });
    await expect(Promise.race([uploads.waitUntilIdle().then(() => "idle"), new Promise((resolve) => setTimeout(() => resolve("timed out"), 50))])).resolves.toBe("idle");
  });

  it("does not start an upload after destruction while account lookup is pending", async () => {
    const session = Promise.withResolvers<{ user: { id: string } }>();
    getCurrentSession.mockReturnValue(session.promise);
    const uploads = createPictureUploads();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored: vi.fn() });
    await Promise.resolve(); uploads.destroy(); session.resolve({ user: { id: "owner" } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(upload).not.toHaveBeenCalled();
  });

  it("reports a refusal without counting it as working and retries the same file", async () => {
    upload.mockResolvedValueOnce({ status: "refused", reason: "wrong_type" }).mockResolvedValueOnce(stored);
    const uploads = createPictureUploads();
    const onStored = vi.fn();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored });
    await uploads.waitUntilIdle();
    expect(uploads.get("a")).toEqual({ status: "refused", reason: "wrong_type" });
    expect(uploads.getWorkingCount()).toBe(0);
    uploads.tryAgain("a"); await uploads.waitUntilIdle();
    expect(upload.mock.calls[1]?.[0].file).toBe(first);
    expect(onStored).toHaveBeenCalledOnce();
  });

  it("retries the same failed file and does not notify after destruction", async () => {
    const pending = Promise.withResolvers<typeof stored>();
    upload.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(pending.promise);
    const uploads = createPictureUploads(); const onStored = vi.fn();
    uploads.start({ key: "a", file: first, dataPageId: page, onStored });
    await uploads.waitUntilIdle(); expect(uploads.get("a")).toEqual({ status: "failed" });
    uploads.tryAgain("a"); await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
    expect(upload.mock.calls[1]?.[0].file).toBe(first);
    uploads.destroy(); pending.resolve(stored); await Promise.resolve();
    expect(onStored).not.toHaveBeenCalled();
  });
});
