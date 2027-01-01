import { describe, expect, it } from "vitest";
import { getDataPageTypeLabel } from "./getDataPageTypeLabel";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";

describe("getDataPageTypeLabel", () => {
  it.each<[DataPageType, string]>([
    ["blank", "Blank"],
    ["dashboard", "Dashboard"],
    ["article", "Article or blog post"],
    ["wrapup", "Year-end wrap-up"],
    ["donor_report", "Donor report"],
  ])("provides the source label for %s", (pageType, label) => {
    expect(getDataPageTypeLabel(pageType).message).toBe(label);
  });
});
