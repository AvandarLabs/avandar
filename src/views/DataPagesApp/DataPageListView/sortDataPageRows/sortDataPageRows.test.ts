/** List sorting, filtering, and counts use the row presented to the editor. */
import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { makeDataPageRows } from "../makeDataPageRows/makeDataPageRows";
import { sortDataPagesForList } from "../sortDataPagesForList/sortDataPagesForList";
import { getDataPageTypeCounts, sortDataPageRows } from "./sortDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

type RowOptions = {
  id: string;
  title: string;
  date: string;
  isMine?: boolean;
  pageType?: DataPageType;
};

function row({
  id,
  title,
  date,
  isMine = true,
  pageType = "blank",
}: Readonly<RowOptions>): DataPageRow {
  return {
    dataPage: createPartialDoubleForTest<DataPage.T>({
      id,
      ownerId: isMine ? "me" : "other",
      updatedAt: date,
      pageType,
      name: title,
    }),
    title,
    lastEditedAt: date,
    isMine,
    isKnownToBeEditable: isMine,
  };
}
const ids = (rows: DataPageRow[]): string[] => {
  return rows.map(({ dataPage }) => {
    return dataPage.id;
  });
};

describe("sortDataPageRows", () => {
  it("uses the existing own-first order without a sort and does not mutate rows", () => {
    const rows = [
      row({ id: "other", title: "Other", date: "2026-06-01", isMine: false }),
      row({ id: "old", title: "Old", date: "2026-01-01" }),
      row({ id: "new", title: "New", date: "2026-03-01" }),
    ];
    expect(ids(sortDataPageRows({ rows, search: {}, locale: "en" }))).toEqual([
      "new",
      "old",
      "other",
    ]);
    expect(ids(rows)).toEqual(["other", "old", "new"]);
    expect(ids(sortDataPageRows({ rows, search: {}, locale: "en" }))).toEqual(
      sortDataPagesForList({
        dataPages: rows.map(({ dataPage }) => {
          return dataPage;
        }),
        currentUserId: "me" as DataPage.T["ownerId"],
      }).map(({ id }) => {
        return id;
      }),
    );
  });

  it("sorts a body-only draft save using its date", () => {
    const pages = [
      row({ id: "old", title: "Published", date: "2026-01-01" }).dataPage,
      row({ id: "new", title: "Other", date: "2026-02-01" }).dataPage,
    ];
    const rows = makeDataPageRows({
      dataPages: pages,
      drafts: [
        {
          dataPageId: pages[0]!.id,
          title: "Draft title",
          updatedAt: "2026-03-01",
          revision: 2,
        },
        {
          dataPageId: pages[1]!.id,
          title: "Other draft",
          updatedAt: "2026-02-01",
          revision: 1,
        },
      ],
      currentUserId: "me" as DataPage.T["ownerId"],
    });
    expect(ids(sortDataPageRows({ rows, search: {}, locale: "en" }))).toEqual([
      "old",
      "new",
    ]);
    expect(rows[0]).toMatchObject({
      title: "Draft title",
      lastEditedAt: "2026-03-01",
    });
    expect(
      ids(
        sortDataPageRows({
          rows,
          search: { sort: "edited", order: "asc" },
          locale: "en",
        }),
      ),
    ).toEqual(["new", "old"]);
  });

  it("sorts edit instants in both directions when offsets reverse text order", () => {
    const rows = [
      row({
        id: "earlier",
        title: "Earlier",
        date: "2026-05-01T10:00:00+02:00",
      }),
      row({ id: "later", title: "Later", date: "2026-05-01T09:00:00Z" }),
    ];
    expect(
      ids(
        sortDataPageRows({
          rows,
          search: { sort: "edited", order: "asc" },
          locale: "en",
        }),
      ),
    ).toEqual(["earlier", "later"]);
    expect(
      ids(
        sortDataPageRows({
          rows,
          search: { sort: "edited", order: "desc" },
          locale: "en",
        }),
      ),
    ).toEqual(["later", "earlier"]);
  });

  it("sorts titles with locale and numeric collation, untitled last and ties newest first", () => {
    const rows = [
      row({ id: "empty", title: "", date: "2026-06-01" }),
      row({ id: "zahl", title: "Zahl", date: "2026-01-01" }),
      row({ id: "week10", title: "Week 10", date: "2026-01-01" }),
      row({ id: "week9old", title: "Week 9", date: "2026-01-01" }),
      row({ id: "week9new", title: "Week 9", date: "2026-02-01" }),
      row({ id: "ahre", title: "Ähre", date: "2026-01-01" }),
    ];
    expect(
      ids(sortDataPageRows({ rows, search: { sort: "title" }, locale: "de" })),
    ).toEqual(["ahre", "week9new", "week9old", "week10", "zahl", "empty"]);
    expect(
      ids(
        sortDataPageRows({
          rows,
          search: { sort: "title", order: "desc" },
          locale: "de",
        }),
      ),
    ).toEqual(["zahl", "week10", "week9new", "week9old", "ahre", "empty"]);
  });

  it("filters by type while counts include all rows in chooser order", () => {
    const rows = [
      row({
        id: "a",
        title: "A",
        date: "2026-01-01",
        isMine: true,
        pageType: "article",
      }),
      row({ id: "b", title: "B", date: "2026-01-01" }),
      row({
        id: "c",
        title: "C",
        date: "2026-01-01",
        isMine: true,
        pageType: "article",
      }),
    ];
    expect(
      ids(
        sortDataPageRows({ rows, search: { type: "article" }, locale: "en" }),
      ),
    ).toEqual(["a", "c"]);
    expect(
      sortDataPageRows({ rows, search: { type: "dashboard" }, locale: "en" }),
    ).toEqual([]);
    expect(getDataPageTypeCounts({ rows })).toEqual([
      { type: "blank", count: 1 },
      { type: "article", count: 2 },
    ]);
  });
});
