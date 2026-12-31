import { describe, expect, it } from "vitest";
import { maskRegisteredDashboardNames } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/maskRegisteredDashboardNames/maskRegisteredDashboardNames";

type MaskCase = {
  name: string;
  text: string;
  entries: ReadonlyArray<readonly [rawName: string, alias: string]>;
  expected: string;
};

const VERBATIM_CASES: MaskCase[] = [
  {
    name: "a marker no name touches",
    text: "Added to [earlier dashboard].",
    entries: [["Sales", "[dashboard 1]"]],
    expected: "Added to [earlier dashboard].",
  },
  {
    name: "a numeric reference no name touches",
    text: "Added to [dashboard 2].",
    entries: [["Sales", "[dashboard 1]"]],
    expected: "Added to [dashboard 2].",
  },
  {
    name: "references containing the name dashboard",
    text: "Compare [earlier dashboard] with [dashboard 2] and dashboard now",
    entries: [["dashboard", "[dashboard 5]"]],
    expected:
      "Compare [earlier dashboard] with [dashboard 2] and [dashboard 5] now",
  },
  {
    name: "references beside the name earlier dashboard",
    text: "Compare [earlier dashboard], [dashboard 2], earlier dashboard",
    entries: [["earlier dashboard", "[dashboard 5]"]],
    expected: "Compare [earlier dashboard], [dashboard 2], [dashboard 5]",
  },
  {
    name: "a marker containing two registered names",
    text: "Added to [earlier dashboard].",
    entries: [
      ["dashboard", "[dashboard 5]"],
      ["earlier dashboard", "[dashboard 6]"],
    ],
    expected: "Added to [earlier dashboard].",
  },
  {
    name: "a numeric reference written in another case and spacing",
    text: "Added to [ DASHBOARD 002 ].",
    entries: [["DASHBOARD", "[dashboard 5]"]],
    expected: "Added to [ DASHBOARD 002 ].",
  },
];

const INERT_CASES: MaskCase[] = [
  {
    name: "a name containing a marker",
    text: "We discussed Cases_Alice [earlier dashboard] Q4 in detail.",
    entries: [["Cases_Alice [earlier dashboard] Q4", "[dashboard 1]"]],
    expected: "We discussed [dashboard] in detail.",
  },
  {
    name: "a name containing a numeric reference",
    text: "We discussed Cases_Alice [dashboard 2] Q4 in detail.",
    entries: [["Cases_Alice [dashboard 2] Q4", "[dashboard 1]"]],
    expected: "We discussed [dashboard] in detail.",
  },
  {
    name: "a name ending just past a marker",
    text: "Added to [earlier dashboard].",
    entries: [["[earlier dashboard].", "[dashboard 1]"]],
    expected: "Added to [dashboard]",
  },
  {
    name: "a name straddling the start of a marker",
    text: "We saw Cases_Alice [earlier dashboard] today",
    entries: [["Cases_Alice [earlier", "[dashboard 1]"]],
    expected: "We saw [dashboard] today",
  },
  {
    name: "a name straddling the end of a marker",
    text: "We saw [earlier dashboard] Q4_Secret today",
    entries: [["dashboard] Q4_Secret", "[dashboard 1]"]],
    expected: "We saw [dashboard] today",
  },
  {
    name: "two names sharing one marker",
    text: "See Alpha [earlier dashboard] Beta_Secret today",
    entries: [
      ["Alpha [earlier dashboard]", "[dashboard 1]"],
      ["[earlier dashboard] Beta_Secret", "[dashboard 2]"],
    ],
    expected: "See [dashboard] today",
  },
  {
    name: "a name crossing a marker that contains another name",
    text: "See Cases_Alice [earlier dashboard] today",
    entries: [
      ["Cases_Alice [earlier dashboard]", "[dashboard 1]"],
      ["dashboard", "[dashboard 2]"],
    ],
    expected: "See [dashboard] today",
  },
  {
    name: "two names of different dashboards sharing a fragment",
    text: "See Alice Cases Beta_Secret today",
    entries: [
      ["Alice Cases", "[dashboard 1]"],
      ["Cases Beta_Secret", "[dashboard 2]"],
    ],
    expected: "See [dashboard] today",
  },
  {
    name: "a name inside the longer name of another dashboard",
    text: "See COVID 2022 today",
    entries: [
      ["COVID", "[dashboard 1]"],
      ["COVID 2022", "[dashboard 2]"],
    ],
    expected: "See [dashboard] today",
  },
  {
    name: "a chain of three names overlapping pair by pair",
    text: "See Alpha Bravo Charlie Delta today",
    entries: [
      ["Alpha Bravo", "[dashboard 1]"],
      ["Bravo Charlie", "[dashboard 2]"],
      ["Charlie Delta", "[dashboard 1]"],
    ],
    expected: "See [dashboard] today",
  },
];

const ALIASED_CASES: MaskCase[] = [
  {
    name: "disjoint names separately",
    text: "Alpha, then Bravo, then Alpha",
    entries: [
      ["Alpha", "[dashboard 1]"],
      ["Bravo", "[dashboard 2]"],
    ],
    expected: "[dashboard 1], then [dashboard 2], then [dashboard 1]",
  },
  {
    name: "touching names separately",
    text: "See AlphaBravo today",
    entries: [
      ["Alpha", "[dashboard 1]"],
      ["Bravo", "[dashboard 2]"],
    ],
    expected: "See [dashboard 1][dashboard 2] today",
  },
  {
    name: "a name touching a marker without changing the marker",
    text: "See Alpha[earlier dashboard]Alpha today",
    entries: [["Alpha", "[dashboard 1]"]],
    expected: "See [dashboard 1][earlier dashboard][dashboard 1] today",
  },
  {
    name: "two overlapping spellings of one dashboard once",
    text: "See Alice Cases Beta today",
    entries: [
      ["Alice Cases", "[dashboard 3]"],
      ["Cases Beta", "[dashboard 3]"],
    ],
    expected: "See [dashboard 3] today",
  },
  {
    name: "occurrences of one name that overlap each other once",
    text: "See abcabcab today",
    entries: [["abcab", "[dashboard 1]"]],
    expected: "See [dashboard 1] today",
  },
  {
    name: "names while ignoring an empty one",
    text: "See Alpha today",
    entries: [
      ["", "[dashboard 1]"],
      ["Alpha", "[dashboard 2]"],
    ],
    expected: "See [dashboard 2] today",
  },
];

/** Rows titled with `%s`, which prints a case name without truncating it. */
function _toRows(cases: readonly MaskCase[]): Array<[string, MaskCase]> {
  return cases.map((maskCase) => {
    return [maskCase.name, maskCase];
  });
}

describe("maskRegisteredDashboardNames", () => {
  it.each(_toRows(VERBATIM_CASES))(
    "keeps %s",
    (_name, { text, entries, expected }) => {
      expect(maskRegisteredDashboardNames({ text, entries })).toBe(expected);
    },
  );

  it.each(_toRows(INERT_CASES))(
    "replaces %s with one inert marker",
    (_name, { text, entries, expected }) => {
      expect(maskRegisteredDashboardNames({ text, entries })).toBe(expected);
    },
  );

  it.each(_toRows(ALIASED_CASES))(
    "aliases %s",
    (_name, { text, entries, expected }) => {
      expect(maskRegisteredDashboardNames({ text, entries })).toBe(expected);
    },
  );
});
