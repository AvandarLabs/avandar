import { describe, expect, it } from "vitest";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import {
  BRONX,
  CODE_LISTS,
  ENTRY_SEX,
  KINGS_HOSTILE,
  KINGS_MARCH,
  LIST_129,
  LIST_MFU,
  makeTestColumn,
  makeTestColumnFill,
  makeTestSqlLayout,
  QUEENS,
  readCombinedOnDuckDb,
} from "@/lib/crosswalks/__tests__/CrosswalkSql.executed.fixtures";

const LAYOUTS = [
  makeTestSqlLayout(
    "layout-kings",
    [
      { id: KINGS_MARCH, name: "Kings 2026-03" },
      { id: KINGS_HOSTILE, name: "Kings O'Brien $& --" },
    ],
    {
      case_id: makeTestColumnFill("CaseNo"),
      sex: makeTestColumnFill("GENDER", { codeListId: LIST_129 }),
      rash_onset_date: makeTestColumnFill("onset_dt", {
        convert: { kind: "parse_date", format: "%m/%d/%Y" },
      }),
      zip: makeTestColumnFill("zip", {
        convert: { kind: "pad_text", length: 5 },
      }),
      age_years: makeTestColumnFill("age_mo", {
        convert: { kind: "multiply", factor: 1 / 12 },
      }),
      county: { kind: "constant", value: "Kings" },
    },
  ),
  makeTestSqlLayout("layout-queens", [{ id: QUEENS, name: "Queens 2026-03" }], {
    case_id: makeTestColumnFill("case_id"),
    sex: makeTestColumnFill("sex", { codeListId: LIST_MFU }),
    rash_onset_date: makeTestColumnFill("rash_onset"),
    zip: makeTestColumnFill("zip_code"),
    county: { kind: "constant", value: "Queens" },
    outbreak_associated: { kind: "empty" },
  }),
  makeTestSqlLayout("layout-bronx", [{ id: BRONX, name: "Bronx 2026-03" }], {
    case_id: { kind: "expression", sql: "concat({Case No}, '-', {year})" },
    sex: makeTestColumnFill("sex", { codeListId: LIST_129, holdsLabels: true }),
  }),
];

function _compile(codesOutputAs: "labels" | "codes"): CrosswalkSql.Output {
  return CrosswalkSql.compile({
    ...CODE_LISTS,
    codesOutputAs,
    sourceColumnName: "source_dataset",
    columns: [
      makeTestColumn("case_id", "varchar"),
      makeTestColumn(
        "sex",
        codesOutputAs === "labels" ? "varchar" : "bigint",
        ENTRY_SEX,
      ),
      makeTestColumn("rash_onset_date", "date"),
      makeTestColumn("zip", "varchar"),
      makeTestColumn("age_years", "double"),
      makeTestColumn("county", "varchar"),
      makeTestColumn("outbreak_associated", "boolean"),
    ],
    layouts: LAYOUTS,
  });
}

describe("CrosswalkSql.compile on DuckDB", () => {
  it("stacks every layout into the combined columns, in labels mode", async () => {
    const { rows } = await readCombinedOnDuckDb(_compile("labels").sql);

    expect(rows).toEqual([
      {
        source_dataset: "Bronx 2026-03",
        case_id: "7-2026",
        sex: "Female",
        rash_onset_date: null,
        zip: null,
        age_years: null,
        county: null,
        outbreak_associated: null,
      },
      {
        source_dataset: "Bronx 2026-03",
        case_id: "8-2026",
        sex: "Male",
        rash_onset_date: null,
        zip: null,
        age_years: null,
        county: null,
        outbreak_associated: null,
      },
      {
        source_dataset: "Kings 2026-03",
        case_id: "K1",
        sex: "Male",
        rash_onset_date: "2026-03-02",
        zip: "00501",
        age_years: 2,
        county: "Kings",
        outbreak_associated: null,
      },
      {
        source_dataset: "Kings 2026-03",
        case_id: "K2",
        sex: "Female",
        rash_onset_date: null,
        zip: "10451",
        age_years: 0.5,
        county: "Kings",
        outbreak_associated: null,
      },
      {
        source_dataset: "Kings O'Brien $& --",
        case_id: "K3",
        sex: "Unknown",
        rash_onset_date: "2026-04-01",
        zip: "1234567",
        age_years: 1.5,
        county: "Kings",
        outbreak_associated: null,
      },
      {
        source_dataset: "Queens 2026-03",
        case_id: "Q1",
        sex: "Male",
        rash_onset_date: "2026-03-05",
        zip: "11368",
        age_years: null,
        county: "Queens",
        outbreak_associated: null,
      },
      {
        source_dataset: "Queens 2026-03",
        case_id: "Q2",
        sex: "Other",
        rash_onset_date: "2026-03-06",
        zip: "11101",
        age_years: null,
        county: "Queens",
        outbreak_associated: null,
      },
    ]);
  });

  it("types every column as the crosswalk says", async () => {
    const { types } = await readCombinedOnDuckDb(_compile("labels").sql);

    expect(types).toEqual({
      source_dataset: "VARCHAR",
      case_id: "VARCHAR",
      sex: "VARCHAR",
      rash_onset_date: "DATE",
      zip: "VARCHAR",
      age_years: "DOUBLE",
      county: "VARCHAR",
      outbreak_associated: "BOOLEAN",
    });
  });

  it("reconciles every coding to the primary codes in codes mode, emptying a code with no counterpart", async () => {
    const { rows, types } = await readCombinedOnDuckDb(_compile("codes").sql);

    expect(
      rows.map((row) => {
        return [row.case_id, row.sex];
      }),
    ).toEqual([
      ["7-2026", "2"],
      ["8-2026", "1"],
      ["K1", "1"],
      ["K2", "2"],
      ["K3", "9"],
      ["Q1", "1"],
      ["Q2", null],
    ]);
    expect(types.sex).toBe("BIGINT");
  });
});
