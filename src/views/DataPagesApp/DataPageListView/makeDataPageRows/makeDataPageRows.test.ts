/** Rows combine page metadata with the draft an editor can read. */
import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { makeDataPageRows } from "./makeDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDraftSummary } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";

const page = ({
  id,
  ownerId,
  name,
  updatedAt,
}: Readonly<{
  id: string;
  ownerId: string;
  name: string;
  updatedAt: string;
}>): DataPage.T => {
  return createPartialDoubleForTest<DataPage.T>({
    id,
    ownerId,
    name,
    updatedAt,
    pageType: "blank",
  });
};
const draft = ({
  dataPageId,
  title,
  updatedAt,
}: Readonly<{
  dataPageId: string;
  title: string;
  updatedAt: string;
}>): DataPageDraftSummary => {
  return {
    dataPageId: dataPageId as DataPage.Id,
    title,
    updatedAt,
    revision: 1,
  };
};

describe("makeDataPageRows", () => {
  it("uses draft titles including blank titles, and compares edit instants", () => {
    const rows = makeDataPageRows({
      dataPages: [
        page({
          id: "a",
          ownerId: "me",
          name: "Published",
          updatedAt: "2026-01-01T10:00:00+02:00",
        }),
        page({
          id: "b",
          ownerId: "other",
          name: "Published too",
          updatedAt: "2026-01-02T09:00:00Z",
        }),
        page({
          id: "c",
          ownerId: "other",
          name: "No draft",
          updatedAt: "2026-01-03T09:00:00Z",
        }),
      ],
      drafts: [
        draft({
          dataPageId: "a",
          title: "Draft",
          updatedAt: "2026-01-01T09:00:00Z",
        }),
        draft({
          dataPageId: "b",
          title: "",
          updatedAt: "2026-01-02T10:00:00+02:00",
        }),
      ],
      currentUserId: "me" as DataPage.T["ownerId"],
    });
    expect(
      rows.map(({ title, lastEditedAt, isMine, isKnownToBeEditable }) => {
        return { title, lastEditedAt, isMine, isKnownToBeEditable };
      }),
    ).toEqual([
      {
        title: "Draft",
        lastEditedAt: "2026-01-01T09:00:00Z",
        isMine: true,
        isKnownToBeEditable: true,
      },
      {
        title: "",
        lastEditedAt: "2026-01-02T09:00:00Z",
        isMine: false,
        isKnownToBeEditable: true,
      },
      {
        title: "No draft",
        lastEditedAt: "2026-01-03T09:00:00Z",
        isMine: false,
        isKnownToBeEditable: false,
      },
    ]);
  });

  it("treats every page as mine while the profile is loading", () => {
    const rows = makeDataPageRows({
      dataPages: [
        page({
          id: "a",
          ownerId: "other",
          name: "A",
          updatedAt: "2026-01-01T00:00:00Z",
        }),
      ],
      drafts: [],
      currentUserId: undefined,
    });
    expect(rows[0]).toMatchObject({ isMine: true, isKnownToBeEditable: false });
  });
});

it("normalizes whitespace-only titles without changing other text", () => {
  const rows = makeDataPageRows({
    dataPages: [
      page({ id: "a", ownerId: "me", name: "Old", updatedAt: "2026-01-01" }),
      page({ id: "b", ownerId: "me", name: "Old", updatedAt: "2026-01-01" }),
    ],
    drafts: [
      draft({ dataPageId: "a", title: "   ", updatedAt: "2026-01-02" }),
      draft({ dataPageId: "b", title: "  Draft  ", updatedAt: "2026-01-02" }),
    ],
    currentUserId: "me" as DataPage.T["ownerId"],
  });
  expect(rows.map(prop("title"))).toEqual(["", "  Draft  "]);
});
