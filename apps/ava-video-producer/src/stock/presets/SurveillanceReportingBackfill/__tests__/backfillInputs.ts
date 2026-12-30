import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  fixtures,
  minimumInput,
} from "../SurveillanceReportingBackfill.fixtures";
import type { Input } from "../SurveillanceReportingBackfill.schema";

type Bin = Input["eventBins"][number];

function _makeDays(labels: readonly string[]): Bin[] {
  return labels.map((label, index) => {
    return { id: `d${index + 1}`, label };
  });
}

/** Records in one list: first the earlier ones, then the late ones. */
function _makeRecords({
  earlier,
  late,
}: Readonly<{
  earlier: readonly string[];
  late: readonly string[];
}>): Input["records"] {
  return [...earlier, ...late].map((eventBinId, index) => {
    return {
      id: `r${String(index + 1).padStart(2, "0")}`,
      label: `Record ${index + 1}`,
      eventBinId,
      firstSnapshot: index < earlier.length ? 0 : 1,
    };
  });
}

const FIVE_DAYS = _makeDays(["Day 1", "Day 2", "Day 3", "Day 4", "Day 5"]);
const WIDE_WORDS = "WWWWW WWWWWW WWWWWW WWWWWWW WWWWW WWWWWW WWW";

/** Inputs by what each one shows. */
export const BACKFILL_INPUTS = {
  /** One late report for each of three days, one of them empty before. */
  default: DEFAULT_INPUT,
  /** One late report, and a record and a day with an empty ID. */
  minimum: minimumInput,
  /** Twelve reports on five days, seven of them late, in the widest words. */
  dense: denseInput,
  /** The records in reverse order, and no outline. */
  changed: changedInput,
  unicode: fixtures[4].input,
  /** Twelve reports of one day, eleven of them late. */
  oneColumn: {
    ...DEFAULT_INPUT,
    records: _makeRecords({ earlier: ["d2"], late: Array(11).fill("d2") }),
  },
  /** All late reports are of the third day. */
  lateToOneDay: {
    ...DEFAULT_INPUT,
    records: DEFAULT_INPUT.records.map((record) => {
      return record.firstSnapshot === 1
        ? { ...record, eventBinId: "d3" }
        : record;
    }),
  },
  /** Three late reports have to pass a column of nine. */
  tallNeighbor: {
    ...DEFAULT_INPUT,
    records: _makeRecords({
      earlier: Array(9).fill("d4"),
      late: ["d1", "d3", "d5"],
    }),
    eventBins: FIVE_DAYS,
  },
  /** Eleven late reports take turns on five days, from the last one on. */
  takingTurns: {
    ...DEFAULT_INPUT,
    records: _makeRecords({
      earlier: ["d1"],
      late: Array.from({ length: 11 }, (_, index) => {
        return `d${5 - (index % 5)}`;
      }),
    }),
    eventBins: _makeDays([
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]),
  },
  /** Late reports whose IDs come before the others, the first for day 5. */
  lateIdsFirst: {
    ...DEFAULT_INPUT,
    records: [
      { id: "x", eventBinId: "d1", firstSnapshot: 0 },
      { id: "y", eventBinId: "d5", firstSnapshot: 0 },
      { id: "a", eventBinId: "d5", firstSnapshot: 1 },
      { id: "b", eventBinId: "d4", firstSnapshot: 1 },
      { id: "c", eventBinId: "d1", firstSnapshot: 1 },
    ].map(({ firstSnapshot, ...record }) => {
      return {
        ...record,
        label: `Record ${record.id}`,
        firstSnapshot: firstSnapshot === 1 ? 1 : 0,
      };
    }),
    eventBins: FIVE_DAYS,
  },
  /** A late report whose ID is empty. */
  emptyId: {
    ...DEFAULT_INPUT,
    records: DEFAULT_INPUT.records.map((record) => {
      return record.id === "d" ? { ...record, id: "" } : record;
    }),
  },
  /** Words of many lines, and a unit that reaches over several columns. */
  widest: {
    ...denseInput,
    records: denseInput.records.map((record, index) => {
      return {
        ...record,
        label: "WWWWWW WWWWWW WWWWWW",
        firstSnapshot: index < 9 ? 0 : 1,
      };
    }),
    eventBins: denseInput.eventBins.map((bin) => {
      return { ...bin, label: "WWWW WWWWWW WWWW" };
    }),
    snapshots: denseInput.snapshots.map(() => {
      return { label: WIDE_WORDS.slice(0, 32) };
    }),
    copy: Object.fromEntries(
      Object.keys(denseInput.copy).map((field) => {
        return [field, WIDE_WORDS.slice(0, 40).trim()];
      }),
    ) as Input["copy"],
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const BACKFILL_INPUT_NAMES = Object.keys(
  BACKFILL_INPUTS,
) as ReadonlyArray<keyof typeof BACKFILL_INPUTS>;
