/** Each kind of choice reads as a sentence when it leaves no rows. */
import { expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { NothingForChoice } from "../NothingForChoice";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";

function _filter(label: string, test: AppliedFilter["test"]): AppliedFilter {
  return {
    filterId: label,
    label,
    target: { datasetId: "a", columnName: label },
    test,
  };
}

it.each<[AppliedFilter[], string]>([
  [[_filter("County", { in: ["Kern"] })], "Nothing for Kern."],
  [[_filter("County", { in: ["Kern", "Napa"] })], "Nothing for Kern, Napa."],
  [
    [_filter("County", { in: ["Kern", "Napa", "Yolo"] })],
    "Nothing for the 3 chosen in County.",
  ],
  [
    [_filter("County", { contains: "ker" })],
    'Nothing for County containing "ker".',
  ],
  [
    [_filter("Month", { from: "2020-05-01", to: "2020-05-31" })],
    "Nothing for Month from May 1, 2020 to May 31, 2020.",
  ],
  [
    [_filter("Month", { from: "2020-05-01" })],
    "Nothing for Month from May 1, 2020 on.",
  ],
  [
    [_filter("Month", { to: "2020-05-31" })],
    "Nothing for Month until May 31, 2020.",
  ],
  [
    [
      _filter("County", { in: ["Kern"] }),
      _filter("Name", { in: ["a", "b"] }),
    ],
    "Nothing for Kern, a, b.",
  ],
  [
    [
      _filter("County", { in: ["Kern"] }),
      _filter("Month", { from: "2020-05-01" }),
    ],
    "Nothing for this choice: Kern, Month: From May 1, 2020.",
  ],
])("says it for %o", (applied, sentence) => {
  render(<NothingForChoice applied={applied} />);
  expect(screen.getByText(sentence)).toBeVisible();
});
