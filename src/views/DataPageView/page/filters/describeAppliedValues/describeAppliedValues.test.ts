import { prop } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import {
  describeAppliedValues,
  formatValueList,
} from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";

function _applied(test: FilterTest) {
  return {
    filterId: "f",
    label: "County",
    target: { datasetId: "a", columnName: "county" },
    test,
  };
}

describe("describeAppliedValues", () => {
  it.each<[FilterTest, string]>([
    [{ in: ["Kern"] }, "Kern"],
    [{ in: ["Kern", "Napa"] }, "Kern, Napa"],
    [{ in: ["Kern", "Napa", "Yolo"] }, "County: 3 chosen"],
    [{ contains: "ker" }, 'County: contains "ker"'],
    [{ from: "2020-05-01", to: "2020-05-31" }, "May 1, 2020 to May 31, 2020"],
    [{ from: "2020-05-01" }, "County: From May 1, 2020"],
    [{ to: "2020-05-31" }, "County: Until May 31, 2020"],
  ])("names the filter where %o alone does not say it", (test, expected) => {
    i18n.loadAndActivate({ locale: "en", messages: {} });
    expect(
      describeAppliedValues({
        applied: [_applied(test)],
        i18n,
      }).map(prop("value")),
    ).toEqual([expected]);
  });
});

describe("formatValueList", () => {
  it("keeps values apart, whatever the language", () => {
    expect(formatValueList(["Kern", "Napa"])).toBe("Kern, Napa");
  });
});
