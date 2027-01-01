/** The type update and the snapshot-transition guard share one web request. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import * as platform from "$/platform/waitForPlatform/waitForPlatform";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { changeDataPageType } from "./changeDataPageType";
import type { DataPage } from "$/models/DataPage/DataPage";

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: { db: vi.fn() },
  };
});

const PAGE = "page" as DataPage.Id;
const OPTIONS = { dataPageId: PAGE, pageType: "article" } as const;
const UPDATED_AT = "2026-03-02T12:00:00.001Z";

function mockUpdate(rows: Array<{ id: DataPage.Id; updated_at: string }>) {
  const select = vi.fn(() => {
    return {
      throwOnError: async () => {
        return { data: rows };
      },
    };
  });
  const is = vi.fn(() => {
    return { select };
  });
  const eq = vi.fn(() => {
    return { is };
  });
  const update = vi.fn(() => {
    return { eq };
  });
  const from = vi.fn(() => {
    return { update };
  });
  vi.mocked(AvaSupabase.db).mockReturnValue(
    createPartialDoubleForTest<ReturnType<typeof AvaSupabase.db>>({ from }),
  );
  return { from, update, eq, is, select };
}

beforeEach(() => {
  vi.mocked(AvaSupabase.db).mockReset();
  vi.spyOn(platform, "waitForPlatform").mockResolvedValue("web");
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("changes only the type when the row has no active snapshot transition", async () => {
  const { from, update, eq, is, select } = mockUpdate([
    { id: PAGE, updated_at: UPDATED_AT },
  ]);
  const read = vi.spyOn(DataPageClient, "getById");

  await expect(changeDataPageType(OPTIONS)).resolves.toEqual({
    status: "changed",
    updatedAt: UPDATED_AT,
  });
  expect(from).toHaveBeenCalledExactlyOnceWith("data_pages");
  expect(update).toHaveBeenCalledExactlyOnceWith({ page_type: "article" });
  expect(eq).toHaveBeenCalledExactlyOnceWith("id", PAGE);
  expect(is).toHaveBeenCalledExactlyOnceWith("snapshot_transition_kind", null);
  expect(select).toHaveBeenCalledExactlyOnceWith("updated_at");
  expect(read).not.toHaveBeenCalled();
});

it("reports publishing when the guarded update finds a transitioning row", async () => {
  mockUpdate([]);
  const read = vi.spyOn(DataPageClient, "getById").mockResolvedValue(
    createPartialDoubleForTest<DataPage.T>({
      snapshotTransitionKind: "publish",
    }),
  );

  await expect(changeDataPageType(OPTIONS)).resolves.toEqual({
    status: "publishing",
  });
  expect(read).toHaveBeenCalledExactlyOnceWith({ id: PAGE });
});

it.each([undefined, createPartialDoubleForTest<DataPage.T>({ id: PAGE })])(
  "rejects a zero-row write without evidence of an active snapshot transition",
  async (page) => {
    mockUpdate([]);
    vi.spyOn(DataPageClient, "getById").mockResolvedValue(page);

    await expect(changeDataPageType(OPTIONS)).rejects.toThrow(
      "The type of this page was not changed",
    );
  },
);

it("propagates a failed read when it cannot tell why the update did not run", async () => {
  mockUpdate([]);
  const error = new Error("read failed");
  vi.spyOn(DataPageClient, "getById").mockRejectedValue(error);

  await expect(changeDataPageType(OPTIONS)).rejects.toBe(error);
});

it("updates the local row on desktop without a web write", async () => {
  vi.mocked(platform.waitForPlatform).mockResolvedValue("desktop");
  const update = vi.spyOn(DataPageClient, "update").mockResolvedValue(
    createPartialDoubleForTest<DataPage.T>({
      id: PAGE,
      pageType: "article",
      updatedAt: UPDATED_AT,
    }),
  );

  await expect(changeDataPageType(OPTIONS)).resolves.toEqual({
    status: "changed",
    updatedAt: UPDATED_AT,
  });
  expect(update).toHaveBeenCalledExactlyOnceWith({
    id: PAGE,
    data: { pageType: "article" },
  });
  expect(AvaSupabase.db).not.toHaveBeenCalled();
});
