import { describe, expect, it } from "vitest";
import {
  ACCOUNT_ID,
  DATA_PAGE_ID,
  DRAFT,
  PAGE,
  setUpWorkspaceStore,
} from "./createWorkspaceDataPageStore.fixtures";
import type { User } from "$/models/User/User";

describe("createWorkspaceDataPageStore", () => {
  it("waits for the same account to return before sending a save", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId.mockResolvedValueOnce(undefined);
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "failed",
    });
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();

    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.saveDraft).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 4,
      expectedAccountId: ACCOUNT_ID,
    });
  });

  it("recognizes a completed save after a temporary session lookup failure", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined);
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "failed",
    });
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(client.saveDraft).toHaveBeenCalledOnce();
    expect(client.getDraft).not.toHaveBeenCalled();
  });

  it("uses the acknowledged claim-time draft revision for a new type once its account returns", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    let storedRevision = 4;
    let storedType = "blank";
    let hasPublishClaim = true;
    client.saveDraft.mockImplementation(
      async ({ expectedRevision, pageType }) => {
        if (expectedRevision !== storedRevision) {
          return { status: "stale" };
        }
        if (!hasPublishClaim && pageType !== undefined) {
          storedType = pageType;
        }
        storedRevision += 1;
        return { status: "saved", revision: storedRevision };
      },
    );
    client.getDraft.mockImplementation(async () => {
      return { ...DRAFT, revision: storedRevision };
    });
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined);

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "failed",
    });
    expect(storedType).toBe("blank");
    expect(store.saveWhileClosing?.(PAGE, 4, "donor_report")).toBe(false);
    hasPublishClaim = false;
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toEqual({
      status: "failed",
    });
    expect(client.saveDraft).toHaveBeenCalledOnce();

    await expect(store.save(PAGE, 4, "donor_report")).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(storedType).toBe("donor_report");
    expect(client.saveDraft).toHaveBeenLastCalledWith({
      dataPageId: DATA_PAGE_ID,
      document: PAGE,
      expectedRevision: 5,
      expectedAccountId: ACCOUNT_ID,
      pageType: "donor_report",
    });
    expect(client.getDraft).not.toHaveBeenCalled();
  });

  it("discards an acknowledgment if a different account returns first", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId
      .mockResolvedValueOnce(ACCOUNT_ID)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce("account-b" as User.Id);

    await expect(store.save(PAGE, 4, "article")).resolves.toEqual({
      status: "failed",
    });
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toMatchObject({
      status: "stale",
    });
    await expect(store.save(PAGE, 4, "donor_report")).resolves.toMatchObject({
      status: "stale",
    });
    expect(client.saveDraft).toHaveBeenCalledOnce();
    expect(client.getDraft).not.toHaveBeenCalled();
  });

  it("expires permanently when a different account follows a missing session", async () => {
    const { store, client, getCurrentAccountId } = setUpWorkspaceStore();
    getCurrentAccountId
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce("account-b" as User.Id);
    await expect(store.save(PAGE, 4, "blank")).resolves.toEqual({
      status: "failed",
    });
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
    await expect(store.save(PAGE, 4, "blank")).resolves.toMatchObject({
      status: "stale",
    });
    expect(store.saveWhileClosing?.(PAGE, 4, "blank")).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();
  });
});
