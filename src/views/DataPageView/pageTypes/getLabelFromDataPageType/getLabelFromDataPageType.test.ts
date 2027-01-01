import { describe, expect, it } from "vitest";
import { getLabelFromDataPageType } from "./getLabelFromDataPageType";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";

describe("getLabelFromDataPageType", () => {
  it.each<[DataPageType, string]>([
    ["blank", "Blank"],
    ["dashboard", "Dashboard"],
    ["article", "Article or blog post"],
    ["wrapup", "Year-end wrap-up"],
    ["donor_report", "Donor report"],
  ])("provides the source label for %s", (pageType, label) => {
    expect(getLabelFromDataPageType(pageType).message).toBe(label);
  });
});
