/** Each kind of choice reads as a sentence when it leaves no rows. */
import { expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { NothingForChoice } from "../NothingForChoice";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";

function _filter({
  label,
  test,
}: {
  label: string;
  test: AppliedFilter["test"];
}): AppliedFilter {
  return {
    filterId: label,
    label,
    target: { datasetId: "a", columnName: label },
    test,
  };
}

it.each<[AppliedFilter[], string]>([
  [[_filter({ label: "County", test: { in: ["Kern"] } })], "Nothing for Kern."],
  [
    [_filter({ label: "County", test: { in: ["Kern", "Napa"] } })],
    "Nothing for Kern, Napa.",
  ],
  [
    [_filter({ label: "County", test: { in: ["Kern", "Napa", "Yolo"] } })],
    "Nothing for the 3 chosen in County.",
  ],
  [
    [_filter({ label: "County", test: { contains: "ker" } })],
    'Nothing for County containing "ker".',
  ],
  [
    [
      _filter({
        label: "Month",
        test: { from: "2020-05-01", to: "2020-05-31" },
      }),
    ],
    "Nothing for Month from May 1, 2020 to May 31, 2020.",
  ],
  [
    [_filter({ label: "Month", test: { from: "2020-05-01" } })],
    "Nothing for Month from May 1, 2020 on.",
  ],
  [
    [_filter({ label: "Month", test: { to: "2020-05-31" } })],
    "Nothing for Month until May 31, 2020.",
  ],
  [
    [
      _filter({ label: "County", test: { in: ["Kern"] } }),
      _filter({ label: "Name", test: { in: ["a", "b"] } }),
    ],
    "Nothing for Kern, a, b.",
  ],
  [
    [
      _filter({ label: "County", test: { in: ["Kern"] } }),
      _filter({ label: "Month", test: { from: "2020-05-01" } }),
    ],
    "Nothing for this choice: Kern, Month: From May 1, 2020.",
  ],
])("says it for %o", (applied, sentence) => {
  render(<NothingForChoice applied={applied} />);
  expect(screen.getByText(sentence)).toBeVisible();
});
