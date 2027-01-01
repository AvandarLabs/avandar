import { describe, expect, it } from "vitest";
import {
  DataPageTypes,
  isDataPageType,
} from "$/models/DataPage/DataPageType/DataPageType.ts";

describe("isDataPageType", () => {
  it.each(["blank", "dashboard", "article", "wrapup", "donor_report"])(
    "accepts %s as a page type",
    (value) => {
      expect(isDataPageType(value)).toBe(true);
    },
  );

  it.each(["page", null, "toString"])("rejects %j as a page type", (value) => {
    expect(isDataPageType(value)).toBe(false);
  });
});

describe("DataPageTypes", () => {
  it("lists all page types in chooser order", () => {
    expect(DataPageTypes).toEqual([
      "blank",
      "dashboard",
      "article",
      "wrapup",
      "donor_report",
    ]);
  });
});
