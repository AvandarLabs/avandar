import { describe, expect, it } from "vitest";
import { CrosswalkMatch } from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatch.ts";
import {
  CASE,
  COUNTY,
  makeColumnProfile,
  ONSET,
  SEX,
  SEX_129,
  SOURCES,
  TARGETS,
  ZIP,
} from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatchModule/__tests__/CrosswalkMatchModule.fixtures.ts";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn.ts";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

describe("CrosswalkMatch.toNameAndTypeProfiles", () => {
  it("builds profiles with no values, so the scorer uses name and type only", () => {
    const [profile] = CrosswalkMatch.toNameAndTypeProfiles({
      datasetId: "dataset-queens" as Dataset.Id,
      datasetName: "Queens 2026-03",
      columns: [{ name: "zip_code", dataType: "varchar" }],
    });

    expect(profile).toMatchObject({
      columnName: "zip_code",
      dataType: "varchar",
      values: undefined,
      rowCount: 0,
      nonNullCount: 0,
    });
  });
});

describe("CrosswalkMatch.matchLayoutColumns", () => {
  const matches = CrosswalkMatch.matchLayoutColumns({
    targets: TARGETS,
    sources: SOURCES,
  });

  it("fills each target from one source, in target order", () => {
    expect(
      matches.map((match) => {
        return [match.columnId, match.sourceColumn, match.band];
      }),
    ).toEqual([
      [CASE, "CaseNo", "suggestion"],
      [SEX, "pt_sex_cd", "suggestion"],
      [ONSET, "onset_dt", "suggestion"],
      [ZIP, "zip", "match"],
    ]);
  });

  it("pins the scores: half the name and the type (0.654), the date name on text (0.708), and zip whose values agree once leading zeros are dropped (0.9)", () => {
    expect(matches[0]?.score).toBeCloseTo(0.6538, 4);
    expect(matches[2]?.score).toBeCloseTo(0.7077, 4);
    expect(matches[3]?.score).toBe(0.9);
  });

  it("says same values when the values agree and the names do not (pt_sex_cd and sex, name 0.5)", () => {
    expect(matches[1]).toMatchObject({ reason: "same_values", score: 0.775 });
    expect(matches[0]?.reason).toBe("name_and_type");
  });

  it("calls GENDER and sex_cd a name match, since their names score 0.67", () => {
    const [match] = CrosswalkMatch.matchLayoutColumns({
      targets: [
        {
          columnId: SEX,
          profile: makeColumnProfile("GENDER", "bigint", [
            ["1", 5],
            ["2", 5],
          ]),
        },
      ],
      sources: [
        makeColumnProfile("sex_cd", "bigint", [
          ["1", 5],
          ["2", 5],
        ]),
      ],
    });

    expect(match?.reason).toBe("name_and_type");
  });

  it("leaves out a pair under the suggestion score (case_dt on a text column scores 0.5)", () => {
    expect(
      CrosswalkMatch.matchLayoutColumns({
        targets: [
          { columnId: CASE, profile: makeColumnProfile("case_id", "varchar") },
        ],
        sources: [makeColumnProfile("case_dt", "date")],
      }),
    ).toEqual([]);
  });

  it("breaks equal scores by target order, then source order", () => {
    const tied = CrosswalkMatch.matchLayoutColumns({
      targets: [
        { columnId: ZIP, profile: makeColumnProfile("zip", "varchar") },
        { columnId: COUNTY, profile: makeColumnProfile("zip_code", "varchar") },
      ],
      sources: [
        makeColumnProfile("ZIP", "varchar"),
        makeColumnProfile("postcode", "varchar"),
      ],
    });

    expect(
      tied.map((match) => {
        return [match.columnId, match.sourceColumn, match.score];
      }),
    ).toEqual([
      [ZIP, "ZIP", 1],
      [COUNTY, "postcode", 1],
    ]);
  });
});

describe("CrosswalkMatch.carryOverFills", () => {
  const FILLS: Array<{
    columnId: CrosswalkColumn.Id;
    fill: CrosswalkMapping.Fill;
  }> = [
    {
      columnId: SEX,
      fill: {
        kind: "column",
        sourceColumn: "gender",
        convert: undefined,
        codeListId: SEX_129.id,
        holdsLabels: false,
      },
    },
    {
      columnId: ZIP,
      fill: {
        kind: "column",
        sourceColumn: "zip",
        convert: { kind: "pad_text", length: 5 },
        codeListId: undefined,
        holdsLabels: false,
      },
    },
    { columnId: COUNTY, fill: { kind: "constant", value: "Bronx" } },
    { columnId: ONSET, fill: { kind: "empty" } },
    {
      columnId: CASE,
      fill: { kind: "expression", sql: "concat({Case No}, '-', {year})" },
    },
  ];

  it("keeps fills whose columns exist, renamed to this layout's spelling", () => {
    expect(
      CrosswalkMatch.carryOverFills({
        fills: FILLS,
        columnNames: ["case no", "GENDER", "zip_code"],
      }),
    ).toEqual([
      {
        columnId: SEX,
        fill: {
          kind: "column",
          sourceColumn: "GENDER",
          convert: undefined,
          codeListId: SEX_129.id,
          holdsLabels: false,
        },
      },
      { columnId: COUNTY, fill: { kind: "constant", value: "Bronx" } },
      { columnId: ONSET, fill: { kind: "empty" } },
    ]);
  });

  it("keeps an expression once every placeholder exists here", () => {
    const carried = CrosswalkMatch.carryOverFills({
      fills: FILLS,
      columnNames: ["Case No", "YEAR"],
    });

    expect(carried).toContainEqual(FILLS[4]);
  });
});
