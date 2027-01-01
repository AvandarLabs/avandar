/** Rows combine page metadata with the draft an editor can read. */
import { describe, expect, it } from "vitest";
import { makeDataPageRows } from "./makeDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDraftSummary } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";

const page = (id: string, ownerId: string, name: string, updatedAt: string): DataPage.T => {
  return { id, ownerId, name, updatedAt, pageType: "blank" } as DataPage.T;
};
const draft = (dataPageId: string, title: string, updatedAt: string): DataPageDraftSummary => {
  return { dataPageId: dataPageId as DataPage.Id, title, updatedAt, revision: 1 };
};

describe("makeDataPageRows", () => {
  it("uses draft titles including blank titles, and compares edit instants", () => {
    const rows = makeDataPageRows({
      dataPages: [
        page("a", "me", "Published", "2026-01-01T10:00:00+02:00"),
        page("b", "other", "Published too", "2026-01-02T09:00:00Z"),
        page("c", "other", "No draft", "2026-01-03T09:00:00Z"),
      ],
      drafts: [draft("a", "Draft", "2026-01-01T09:00:00Z"), draft("b", "", "2026-01-02T10:00:00+02:00")],
      currentUserId: "me",
    });
    expect(rows.map(({ title, lastEditedAt, isMine, isKnownToBeEditable }) => {
      return { title, lastEditedAt, isMine, isKnownToBeEditable };
    })).toEqual([
      { title: "Draft", lastEditedAt: "2026-01-01T09:00:00Z", isMine: true, isKnownToBeEditable: true },
      { title: "", lastEditedAt: "2026-01-02T09:00:00Z", isMine: false, isKnownToBeEditable: true },
      { title: "No draft", lastEditedAt: "2026-01-03T09:00:00Z", isMine: false, isKnownToBeEditable: false },
    ]);
  });

  it("treats every page as mine while the profile is loading", () => {
    const rows = makeDataPageRows({ dataPages: [page("a", "other", "A", "2026-01-01T00:00:00Z")], drafts: [], currentUserId: undefined });
    expect(rows[0]).toMatchObject({ isMine: true, isKnownToBeEditable: false });
  });
});

it("normalizes whitespace-only titles without changing other text", () => {
  const rows = makeDataPageRows({
    dataPages: [page("a", "me", "Old", "2026-01-01"), page("b", "me", "Old", "2026-01-01")],
    drafts: [draft("a", "   ", "2026-01-02"), draft("b", "  Draft  ", "2026-01-02")],
    currentUserId: "me",
  });
  expect(rows.map((row) => row.title)).toEqual(["", "  Draft  "]);
});
