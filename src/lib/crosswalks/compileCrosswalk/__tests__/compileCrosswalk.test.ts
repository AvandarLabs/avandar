import { describe, expect, it } from "vitest";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import {
  CASE_ID,
  compileTestDraft,
  DATASETS_BY_ID,
  ENTRIES_BY_ID,
  ENTRY_SEX,
  KINGS_COLUMNS,
  makeTestColumnFill,
  makeTestDraft,
  makeTestMapping,
  SEX,
  SEX_129,
  SEX_MFU,
} from "@/lib/crosswalks/compileCrosswalk/__tests__/compileCrosswalk.fixtures";
import { compileCrosswalk } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

describe("compileCrosswalk", () => {
  it("compiles every layout's datasets with the source column first", () => {
    const result = compileTestDraft(makeTestDraft());

    expect(result.status).toBe("ready");
    if (result.status !== "ready") {
      return;
    }
    expect(result.includedDatasetIds).toEqual([
      "dataset-k1",
      "dataset-k2",
      "dataset-q1",
    ]);
    expect(result.columns).toEqual([
      { name: "source_dataset", dataType: "varchar" },
      { name: "case_id", dataType: "varchar" },
      { name: "sex", dataType: "varchar" },
    ]);
    expect(result.sql).toContain(`'Kings 2026-04' AS "__ava_source_dataset"`);
  });

  it("binds each governed column to its entry's primary list, holding labels in labels mode", () => {
    const result = compileTestDraft(makeTestDraft());

    expect(result.status === "ready" && result.bindings).toEqual([
      {
        columnName: "sex",
        dictionaryId: ENTRY_SEX.dictionaryId,
        entryId: ENTRY_SEX.entryId,
        codeListId: SEX_129.id,
        direction: "encode",
      },
    ]);
  });

  it("binds governed columns as holding codes in codes mode", () => {
    const result = compileTestDraft(makeTestDraft({ codesOutputAs: "codes" }));

    expect(result.status === "ready" && result.bindings[0]?.direction).toBe(
      "decode",
    );
  });

  it("binds nothing for a column whose entry is gone", () => {
    const result = compileCrosswalk({
      draft: makeTestDraft(),
      datasetsById: DATASETS_BY_ID,
      entriesById: new Map(),
    });

    expect(result.status === "ready" && result.bindings).toEqual([]);
  });

  it("fingerprints every code list the SQL embedded", () => {
    const result = compileTestDraft(makeTestDraft());

    expect(result.status === "ready" && result.compiledCodeLists).toEqual([
      {
        codeListId: SEX_129.id,
        fingerprint: CrosswalkSql.getCodeListFingerprint(SEX_129.pairs),
      },
      {
        codeListId: SEX_MFU.id,
        fingerprint: CrosswalkSql.getCodeListFingerprint(SEX_MFU.pairs),
      },
    ]);
  });

  it("counts the datasets of layouts not yet confirmed", () => {
    expect(compileTestDraft(makeTestDraft()).problems).toEqual([
      { kind: "unconfirmed", datasetCount: 1 },
    ]);
  });

  it("leaves out and counts a skipped layout's datasets", () => {
    const draft = makeTestDraft();
    const result = compileTestDraft({
      ...draft,
      layouts: [draft.layouts[0]!, { ...draft.layouts[1]!, status: "skipped" }],
    });

    expect(result.status === "ready" && result.includedDatasetIds).toEqual([
      "dataset-k1",
      "dataset-k2",
    ]);
    expect(result.problems).toEqual([{ kind: "skipped", datasetCount: 1 }]);
  });

  it("leaves out a dataset whose columns changed since it was mapped", () => {
    const draft = makeTestDraft();
    const result = compileTestDraft({
      ...draft,
      layouts: [
        {
          ...draft.layouts[0]!,
          datasetIds: ["dataset-b1", "dataset-k1"] as Dataset.Id[],
        },
        draft.layouts[1]!,
      ],
    });

    expect(result.status === "ready" && result.includedDatasetIds).toEqual([
      "dataset-k1",
      "dataset-q1",
    ]);
    expect(result.problems).toContainEqual({
      kind: "columns_changed",
      datasetId: "dataset-b1",
      datasetName: "Bronx 2026-03",
    });
  });

  it("leaves out a layout with no dataset, even the reference", () => {
    const draft = makeTestDraft();
    const result = compileTestDraft({
      ...draft,
      layouts: [{ ...draft.layouts[0]!, datasetIds: [] }, draft.layouts[1]!],
    });

    expect(result.status === "ready" && result.includedDatasetIds).toEqual([
      "dataset-q1",
    ]);
  });

  it("blocks on a Combine expression naming a column the layout lacks", () => {
    const draft = makeTestDraft();
    const result = compileTestDraft({
      ...draft,
      mappings: {
        ...draft.mappings,
        "layout-queens": {
          [CASE_ID]: makeTestMapping({
            kind: "expression",
            sql: "upper({CaseNo})",
          }),
        },
      },
    });

    expect(result).toEqual({
      status: "blocked",
      problems: [
        {
          kind: "invalid_expression",
          layoutId: "layout-queens",
          columnId: CASE_ID,
        },
        { kind: "unconfirmed", datasetCount: 1 },
      ],
    });
  });

  it("compiles a Combine expression over the layout's own columns", () => {
    const draft = makeTestDraft();
    const result = compileTestDraft({
      ...draft,
      mappings: {
        ...draft.mappings,
        "layout-queens": {
          [CASE_ID]: makeTestMapping({
            kind: "expression",
            sql: "upper({Full_Name})",
          }),
        },
      },
    });

    expect(result.status === "ready" && result.sql).toContain(
      `TRY_CAST((upper("Full_Name")) AS VARCHAR) AS "case_id"`,
    );
  });

  it("reports a fill whose code list is gone, and lets its values pass through", () => {
    const draft = makeTestDraft();
    const result = compileTestDraft({
      ...draft,
      mappings: {
        ...draft.mappings,
        "layout-queens": {
          [SEX]: makeTestMapping(
            makeTestColumnFill("sex", "list-gone" as DataDictionaryCodeList.Id),
          ),
        },
      },
    });

    expect(result.status).toBe("ready");
    expect(result.problems).toContainEqual({
      kind: "missing_code_list",
      layoutId: "layout-queens",
      columnId: SEX,
    });
    expect(result.status === "ready" && result.sql).toContain(
      `CAST("sex" AS VARCHAR) AS "sex"`,
    );
  });

  it("blocks when every layout is skipped", () => {
    const draft = makeTestDraft();
    const result = compileTestDraft({
      ...draft,
      layouts: draft.layouts.map((layout) => {
        return { ...layout, status: "skipped" as const };
      }),
    });

    expect(result).toEqual({
      status: "blocked",
      problems: [
        { kind: "skipped", datasetCount: 3 },
        { kind: "nothing_to_combine" },
      ],
    });
  });

  it("reports a dataset it cannot read as left out, named by its id", () => {
    const draft = makeTestDraft();
    const result = compileCrosswalk({
      draft,
      datasetsById: new Map(
        [...DATASETS_BY_ID].filter(([datasetId]) => {
          return datasetId !== "dataset-k2";
        }),
      ),
      entriesById: ENTRIES_BY_ID,
    });

    expect(result.status === "ready" && result.includedDatasetIds).toEqual([
      "dataset-k1",
      "dataset-q1",
    ]);
    expect(result.problems).toContainEqual({
      kind: "columns_changed",
      datasetId: "dataset-k2",
      datasetName: "dataset-k2",
    });
  });

  describe("when a layout's datasets type a column differently", () => {
    function _kingsDataset({
      id,
      name,
      dataType,
      readColumn,
    }: {
      id: string;
      name: string;
      dataType: AvaDataType.T;
      readColumn: string;
    }): CrosswalkLayout.Dataset {
      return {
        id: id as Dataset.Id,
        name,
        columns: KINGS_COLUMNS.map((columnName) => {
          return {
            name: columnName,
            dataType: columnName === readColumn ? dataType : "varchar",
          };
        }),
      };
    }

    function _compileKingsTypes({
      firstType,
      secondType,
      readColumn = "GENDER",
    }: {
      firstType: AvaDataType.T;
      secondType: AvaDataType.T;
      readColumn?: string;
    }): ReturnType<typeof compileCrosswalk> {
      return compileCrosswalk({
        draft: makeTestDraft(),
        datasetsById: new Map([
          ...DATASETS_BY_ID,
          [
            "dataset-k1",
            _kingsDataset({
              id: "dataset-k1",
              name: "Kings 2026-03",
              dataType: firstType,
              readColumn,
            }),
          ],
          [
            "dataset-k2",
            _kingsDataset({
              id: "dataset-k2",
              name: "Kings 2026-04",
              dataType: secondType,
              readColumn,
            }),
          ],
        ]),
        entriesById: ENTRIES_BY_ID,
      });
    }

    it.each([
      ["bigint", "date"],
      ["date", "boolean"],
      ["bigint", "timestamp"],
      ["time", "date"],
      ["double", "time"],
    ] as const)(
      "leaves out a %s dataset stacked with a %s one",
      (first, second) => {
        const result = _compileKingsTypes({
          firstType: first,
          secondType: second,
        });

        expect(result.status === "ready" && result.includedDatasetIds).toEqual([
          "dataset-k1",
          "dataset-q1",
        ]);
        expect(result.problems).toContainEqual({
          kind: "column_types_differ",
          datasetId: "dataset-k2",
          datasetName: "Kings 2026-04",
        });
      },
    );

    it.each([
      ["bigint", "double"],
      ["date", "timestamp"],
      ["boolean", "varchar"],
      ["date", "varchar"],
      ["bigint", "bigint"],
    ] as const)("stacks a %s dataset with a %s one", (first, second) => {
      const result = _compileKingsTypes({
        firstType: first,
        secondType: second,
      });

      expect(result.status === "ready" && result.includedDatasetIds).toEqual([
        "dataset-k1",
        "dataset-k2",
        "dataset-q1",
      ]);
      expect(result.problems).toEqual([
        { kind: "unconfirmed", datasetCount: 1 },
      ]);
    });

    it("ignores a column no fill of the layout reads", () => {
      const result = _compileKingsTypes({
        firstType: "bigint",
        secondType: "date",
        readColumn: "unread",
      });

      expect(result.status === "ready" && result.includedDatasetIds).toEqual([
        "dataset-k1",
        "dataset-k2",
        "dataset-q1",
      ]);
    });
  });

  it("drops the source column when the crosswalk adds none", () => {
    const result = compileTestDraft(makeTestDraft({ addsSourceColumn: false }));

    expect(result.status === "ready" && result.columns[0]?.name).toBe(
      "case_id",
    );
    expect(result.status === "ready" && result.sql).not.toContain(
      "source_dataset",
    );
  });
});
