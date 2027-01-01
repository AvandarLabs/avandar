import { prop } from "@avandar/utils";
/** Conflict snapshots accumulate and only explicit release removes them. */
import { expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { reduceHeldVersions } from "./HeldVersions";

it("keeps both conflicts when the author shows the newer page twice", () => {
  const document = DataPageDocument.makeEmpty();
  const first = reduceHeldVersions([], {
    type: "hold",
    id: "one",
    document,
    pageType: "article",
  });
  const offScreen = reduceHeldVersions(first, { type: "leaveScreen" });
  const second = reduceHeldVersions(offScreen, {
    type: "hold",
    id: "two",
    document,
    pageType: "dashboard",
  });
  expect(
    second.map(({ id, isOnScreen, pageType }) => {
      return { id, isOnScreen, pageType };
    }),
  ).toEqual([
    { id: "one", isOnScreen: false, pageType: "article" },
    { id: "two", isOnScreen: true, pageType: "dashboard" },
  ]);
  expect(
    reduceHeldVersions(second, { type: "leaveScreen" }).every((version) => {
      return !version.isOnScreen;
    }),
  ).toBe(true);
  expect(
    reduceHeldVersions(second, { type: "letGo", id: "one" }).map(prop("id")),
  ).toEqual(["two"]);
  expect(first[0]?.isOnScreen).toBe(true);
});
