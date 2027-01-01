/** List sorting, filtering, and counts use the row presented to the editor. */
import { describe, expect, it } from "vitest";
import { makeDataPageRows } from "../makeDataPageRows/makeDataPageRows";
import { sortDataPagesForList } from "../sortDataPagesForList/sortDataPagesForList";
import { getDataPageTypeCounts, sortDataPageRows } from "./sortDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

function row(id: string, title: string, date: string, isMine = true, pageType: DataPageType = "blank"): DataPageRow {
  return { dataPage: { id, ownerId: isMine ? "me" : "other", updatedAt: date, pageType, name: title } as DataPage.T, title, lastEditedAt: date, isMine, isKnownToBeEditable: isMine };
}
const ids = (rows: DataPageRow[]): string[] => rows.map(({ dataPage }) => dataPage.id);

describe("sortDataPageRows", () => {
  it("uses the existing own-first order without a sort and does not mutate rows", () => {
    const rows = [row("other", "Other", "2026-06-01", false), row("old", "Old", "2026-01-01"), row("new", "New", "2026-03-01")];
    expect(ids(sortDataPageRows({ rows, search: {}, locale: "en" }))).toEqual(["new", "old", "other"]);
    expect(ids(rows)).toEqual(["other", "old", "new"]);
    expect(ids(sortDataPageRows({ rows, search: {}, locale: "en" }))).toEqual(sortDataPagesForList({ dataPages: rows.map(({ dataPage }) => dataPage), currentUserId: "me" }).map(({ id }) => id));
  });

  it("sorts a body-only draft save using its date", () => {
    const pages = [row("old", "Published", "2026-01-01").dataPage, row("new", "Other", "2026-02-01").dataPage];
    const rows = makeDataPageRows({ dataPages: pages, drafts: [
      { dataPageId: pages[0]!.id, title: "Draft title", updatedAt: "2026-03-01", revision: 2 },
      { dataPageId: pages[1]!.id, title: "Other draft", updatedAt: "2026-02-01", revision: 1 },
    ], currentUserId: "me" });
    expect(ids(sortDataPageRows({ rows, search: {}, locale: "en" }))).toEqual(["old", "new"]);
    expect(rows[0]).toMatchObject({ title: "Draft title", lastEditedAt: "2026-03-01" });
    expect(ids(sortDataPageRows({ rows, search: { sort: "edited", order: "asc" }, locale: "en" }))).toEqual(["new", "old"]);
  });

  it("sorts edit instants in both directions when offsets reverse text order", () => {
    const rows = [
      row("earlier", "Earlier", "2026-05-01T10:00:00+02:00"),
      row("later", "Later", "2026-05-01T09:00:00Z"),
    ];
    expect(ids(sortDataPageRows({ rows, search: { sort: "edited", order: "asc" }, locale: "en" }))).toEqual(["earlier", "later"]);
    expect(ids(sortDataPageRows({ rows, search: { sort: "edited", order: "desc" }, locale: "en" }))).toEqual(["later", "earlier"]);
  });

  it("sorts titles with locale and numeric collation, untitled last and ties newest first", () => {
    const rows = [row("empty", "", "2026-06-01"), row("zahl", "Zahl", "2026-01-01"), row("week10", "Week 10", "2026-01-01"), row("week9old", "Week 9", "2026-01-01"), row("week9new", "Week 9", "2026-02-01"), row("ahre", "Ähre", "2026-01-01")];
    expect(ids(sortDataPageRows({ rows, search: { sort: "title" }, locale: "de" }))).toEqual(["ahre", "week9new", "week9old", "week10", "zahl", "empty"]);
    expect(ids(sortDataPageRows({ rows, search: { sort: "title", order: "desc" }, locale: "de" }))).toEqual(["zahl", "week10", "week9new", "week9old", "ahre", "empty"]);
  });

  it("filters by type while counts include all rows in chooser order", () => {
    const rows = [row("a", "A", "2026-01-01", true, "article"), row("b", "B", "2026-01-01"), row("c", "C", "2026-01-01", true, "article")];
    expect(ids(sortDataPageRows({ rows, search: { type: "article" }, locale: "en" }))).toEqual(["a", "c"]);
    expect(sortDataPageRows({ rows, search: { type: "dashboard" }, locale: "en" })).toEqual([]);
    expect(getDataPageTypeCounts(rows)).toEqual([{ type: "blank", count: 1 }, { type: "article", count: 2 }]);
  });
});
