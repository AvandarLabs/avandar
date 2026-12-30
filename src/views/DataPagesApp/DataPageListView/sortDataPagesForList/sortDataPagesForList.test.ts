import { describe, expect, it } from "vitest";
import { sortDataPagesForList } from "@/views/DataPagesApp/DataPageListView/sortDataPagesForList/sortDataPagesForList";
import type { DataPage } from "$/models/DataPage/DataPage";

function makeDataPage({
  id,
  ownerId,
  updatedAt,
}: {
  id: string;
  ownerId: string;
  updatedAt: string;
}): DataPage.T {
  return { id, ownerId, updatedAt } as DataPage.T;
}

describe("sortDataPagesForList", () => {
  it("puts your own dashboards first, then everything else, each newest first", () => {
    const mine1 = makeDataPage({
      id: "a",
      ownerId: "me",
      updatedAt: "2026-01-01T00:00:00Z",
    });
    const mine2 = makeDataPage({
      id: "b",
      ownerId: "me",
      updatedAt: "2026-03-01T00:00:00Z",
    });
    const theirs = makeDataPage({
      id: "c",
      ownerId: "them",
      updatedAt: "2026-06-01T00:00:00Z",
    });
    expect(
      sortDataPagesForList({
        dataPages: [theirs, mine1, mine2],
        currentUserId: "me",
      }).map((d) => {
        return d.id;
      }),
    ).toEqual(["b", "a", "c"]);
  });

  it("falls back to newest first when there is no current user yet", () => {
    // The profile can still be loading. With nobody to own anything, every
    // data page belongs to the same group and only recency can order them.
    const older = makeDataPage({
      id: "a",
      ownerId: "me",
      updatedAt: "2026-01-01T00:00:00Z",
    });
    const newer = makeDataPage({
      id: "b",
      ownerId: "them",
      updatedAt: "2026-06-01T00:00:00Z",
    });
    expect(
      sortDataPagesForList({
        dataPages: [older, newer],
        currentUserId: undefined,
      }).map((d) => {
        return d.id;
      }),
    ).toEqual(["b", "a"]);
  });

  it("leaves the caller's array untouched", () => {
    // The input is query-cache data in production, so sorting in place would
    // mutate state React never saw change.
    const input = [
      makeDataPage({
        id: "a",
        ownerId: "them",
        updatedAt: "2026-01-01T00:00:00Z",
      }),
      makeDataPage({
        id: "b",
        ownerId: "me",
        updatedAt: "2026-03-01T00:00:00Z",
      }),
    ];
    const result = sortDataPagesForList({
      dataPages: input,
      currentUserId: "me",
    });
    expect(
      input.map((d) => {
        return d.id;
      }),
    ).toEqual(["a", "b"]);
    expect(result).not.toBe(input);
  });

  it("keeps equal timestamps in their original order", () => {
    // `updatedAt` has second-level ties in practice, and an unstable tiebreak
    // would reshuffle the grid on every unrelated re-render.
    const first = makeDataPage({
      id: "a",
      ownerId: "me",
      updatedAt: "2026-05-01T00:00:00Z",
    });
    const second = makeDataPage({
      id: "b",
      ownerId: "me",
      updatedAt: "2026-05-01T00:00:00Z",
    });
    const third = makeDataPage({
      id: "c",
      ownerId: "me",
      updatedAt: "2026-05-01T00:00:00Z",
    });
    expect(
      sortDataPagesForList({
        dataPages: [first, second, third],
        currentUserId: "me",
      }).map((d) => {
        return d.id;
      }),
    ).toEqual(["a", "b", "c"]);
  });

  it("orders by instant, not by the digits of the timestamp", () => {
    // A non-UTC offset sorts wrong under text comparison: "2026-05-01T09:00"
    // in +05:00 is EARLIER than "2026-05-01T06:00" in UTC, but reads later.
    const earlierInstant = makeDataPage({
      id: "a",
      ownerId: "me",
      updatedAt: "2026-05-01T09:00:00+05:00",
    });
    const laterInstant = makeDataPage({
      id: "b",
      ownerId: "me",
      updatedAt: "2026-05-01T06:00:00Z",
    });
    expect(
      sortDataPagesForList({
        dataPages: [earlierInstant, laterInstant],
        currentUserId: "me",
      }).map((d) => {
        return d.id;
      }),
    ).toEqual(["b", "a"]);
  });
});
