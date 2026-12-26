import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid.ts";
import { getCodingsFromProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposalModule/getCodingsFromProposal/getCodingsFromProposal.ts";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type { DictionaryProposalEntry } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal.types.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

const BRONX_ID = uuid<Dataset.Id>();
const ERIE_ID = uuid<Dataset.Id>();

function _column({
  columnName,
  counts,
  datasetId = BRONX_ID,
}: {
  columnName: string;
  counts: Readonly<Record<string, number>>;
  datasetId?: Dataset.Id;
}): ColumnProfile.T {
  const values = Object.entries(counts).map(([value, rowCount]) => {
    return { value, rowCount };
  });
  return {
    datasetId,
    datasetName: "Bronx",
    columnName,
    dataType: "varchar",
    rowCount: 500,
    nonNullCount: 500,
    distinctCount: values.length,
    values,
    dateShare: undefined,
    numberRange: undefined,
  };
}

function _entry({
  name,
  kind,
  columns,
  overrides = {},
}: {
  name: string;
  kind: DataDictionaryEntry.Kind;
  columns: ColumnProfile.T[];
  overrides?: Partial<DictionaryProposalEntry>;
}): DictionaryProposalEntry {
  return {
    key: `k:${name}`,
    name,
    columns,
    suggestedColumns: [],
    suggestionReason: undefined,
    kind,
    isIncluded: true,
    description: "",
    isDescriptionSuggested: false,
    ...overrides,
  };
}

const SEX_COUNTS = { "1": 260, "2": 230, "9": 10 };
const YES_NO_UNKNOWN = { "1": 50, "2": 40, "9": 5 };

describe("getCodingsFromProposal", () => {
  it("names a single entry's list after the entry and its codes", () => {
    const { codeLists, codeListKeysByEntryKey } = getCodingsFromProposal({
      entries: [
        _entry({
          name: "GENDER",
          kind: "categorical",
          columns: [_column({ columnName: "GENDER", counts: SEX_COUNTS })],
        }),
      ],
    });
    expect(codeLists).toHaveLength(1);
    expect(codeLists[0]?.name).toBe("GENDER (1/2/9)");
    expect(codeLists[0]?.entryKeys).toEqual(["k:GENDER"]);
    expect(codeListKeysByEntryKey["k:GENDER"]).toEqual([codeLists[0]?.key]);
  });

  it("gives an entry with other codes a second list, the larger first", () => {
    const entry = _entry({
      name: "GENDER",
      kind: "categorical",
      columns: [_column({ columnName: "GENDER", counts: SEX_COUNTS })],
      overrides: {
        suggestedColumns: [
          _column({
            columnName: "sex",
            counts: { M: 120, F: 110, U: 5 },
            datasetId: ERIE_ID,
          }),
        ],
        suggestionReason: "other_codes",
      },
    });
    const { codeLists, codeListKeysByEntryKey } = getCodingsFromProposal({
      entries: [entry],
    });
    const names = (codeListKeysByEntryKey["k:GENDER"] ?? []).map((key) => {
      return codeLists.find((list) => {
        return list.key === key;
      })?.name;
    });
    expect(names).toEqual(["GENDER (1/2/9)", "GENDER (M/F/U)"]);
  });

  it("merges spellings that differ only in case into one code", () => {
    const entry = _entry({
      name: "sex",
      kind: "categorical",
      columns: [
        _column({ columnName: "sex", counts: { M: 100 } }),
        _column({
          columnName: "sex",
          counts: { m: 20, F: 90 },
          datasetId: ERIE_ID,
        }),
      ],
    });
    const { codeLists } = getCodingsFromProposal({ entries: [entry] });
    expect(codeLists[0]?.values).toEqual([
      { value: "M", rowCount: 120 },
      { value: "F", rowCount: 90 },
    ]);
  });

  it("shares one list between entries with the same codes and first word", () => {
    const { codeLists } = getCodingsFromProposal({
      entries: [
        _entry({
          name: "symptom_fever",
          kind: "categorical",
          columns: [
            _column({ columnName: "symptom_fever", counts: YES_NO_UNKNOWN }),
          ],
        }),
        _entry({
          name: "symptom_rash",
          kind: "categorical",
          columns: [
            _column({ columnName: "symptom_rash", counts: YES_NO_UNKNOWN }),
          ],
        }),
      ],
    });
    expect(codeLists).toHaveLength(1);
    expect(codeLists[0]?.name).toBe("symptom (1/2/9)");
    expect(codeLists[0]?.entryKeys).toEqual([
      "k:symptom_fever",
      "k:symptom_rash",
    ]);
  });

  it("shares one list between entries whose codes are the same words, whatever their names", () => {
    const yesNoUnknown = { Y: 50, N: 40, U: 5 };
    const { codeLists } = getCodingsFromProposal({
      entries: [
        _entry({
          name: "fever",
          kind: "categorical",
          columns: [_column({ columnName: "fever", counts: yesNoUnknown })],
        }),
        _entry({
          name: "rash",
          kind: "categorical",
          columns: [_column({ columnName: "rash", counts: yesNoUnknown })],
        }),
        _entry({
          name: "cough",
          kind: "categorical",
          columns: [_column({ columnName: "cough", counts: yesNoUnknown })],
        }),
      ],
    });
    expect(codeLists).toHaveLength(1);
    expect(codeLists[0]?.name).toBe("fever, rash, cough (Y/N/U)");
  });

  it("keeps word codes apart when they are not the same", () => {
    const { codeLists } = getCodingsFromProposal({
      entries: [
        _entry({
          name: "fever",
          kind: "categorical",
          columns: [
            _column({ columnName: "fever", counts: { Y: 50, N: 40, U: 5 } }),
          ],
        }),
        _entry({
          name: "hosp_yn",
          kind: "categorical",
          columns: [
            _column({ columnName: "hosp_yn", counts: { Y: 50, N: 40 } }),
          ],
        }),
      ],
    });
    expect(codeLists).toHaveLength(2);
  });

  it("keeps a list's key when its entry is renamed", () => {
    const entry = _entry({
      name: "GENDER",
      kind: "categorical",
      columns: [_column({ columnName: "GENDER", counts: SEX_COUNTS })],
    });
    const before = getCodingsFromProposal({ entries: [entry] }).codeLists[0];
    const after = getCodingsFromProposal({
      entries: [{ ...entry, name: "sex_at_intake" }],
    }).codeLists[0];
    expect(after?.key).toBe(before?.key);
    expect(after?.name).toBe("sex_at_intake (1/2/9)");
  });

  it("keeps entries with the same numeric codes but another first word apart", () => {
    const { codeLists } = getCodingsFromProposal({
      entries: [
        _entry({
          name: "GENDER",
          kind: "categorical",
          columns: [_column({ columnName: "GENDER", counts: SEX_COUNTS })],
        }),
        _entry({
          name: "fever",
          kind: "categorical",
          columns: [_column({ columnName: "fever", counts: SEX_COUNTS })],
        }),
      ],
    });
    expect(codeLists).toHaveLength(2);
  });

  it("keeps an ordered list in scale order", () => {
    const { codeLists } = getCodingsFromProposal({
      entries: [
        _entry({
          name: "ses_cat",
          kind: "ordered",
          columns: [
            _column({
              columnName: "ses_cat",
              counts: { "4": 50, "1": 100, "3": 70, "2": 90 },
            }),
          ],
        }),
      ],
    });
    expect(codeLists[0]?.isOrdered).toBe(true);
    expect(
      codeLists[0]?.values.map((item) => {
        return item.value;
      }),
    ).toEqual(["1", "2", "3", "4"]);
  });

  it("gives excluded and description-only entries no list", () => {
    const { codeLists, codeListKeysByEntryKey } = getCodingsFromProposal({
      entries: [
        _entry({
          name: "GENDER",
          kind: "categorical",
          columns: [_column({ columnName: "GENDER", counts: SEX_COUNTS })],
          overrides: { isIncluded: false },
        }),
        _entry({
          name: "case_id",
          kind: "identifier",
          columns: [_column({ columnName: "case_id", counts: { A1: 1 } })],
        }),
      ],
    });
    expect(codeLists).toEqual([]);
    expect(codeListKeysByEntryKey).toEqual({});
  });

  it("merges codings into one whatever order the columns come in", () => {
    const entry = _entry({
      name: "grade",
      kind: "categorical",
      columns: [
        _column({ columnName: "grade", counts: { "1": 10, "2": 10 } }),
        _column({
          columnName: "grade",
          counts: { "3": 10, "4": 10 },
          datasetId: ERIE_ID,
        }),
        _column({
          columnName: "grade",
          counts: { "1": 5, "2": 5, "3": 5, "4": 5 },
          datasetId: ERIE_ID,
        }),
      ],
    });
    const { codeLists, codeListKeysByEntryKey } = getCodingsFromProposal({
      entries: [entry],
    });
    expect(codeLists).toHaveLength(1);
    expect(codeListKeysByEntryKey["k:grade"]).toHaveLength(1);
    expect(codeLists[0]?.values).toHaveLength(4);
  });

  it("reads zero-padded codes as the codes without padding", () => {
    const entry = _entry({
      name: "grade",
      kind: "categorical",
      columns: [
        _column({ columnName: "grade", counts: { "1": 10, "2": 10, "3": 10 } }),
        _column({
          columnName: "grade",
          counts: { "01": 5, "02": 5, "03": 5 },
          datasetId: ERIE_ID,
        }),
      ],
    });
    const { codeLists } = getCodingsFromProposal({ entries: [entry] });
    expect(codeLists).toHaveLength(1);
    expect(codeLists[0]?.values).toEqual([
      { value: "1", rowCount: 15 },
      { value: "2", rowCount: 15 },
      { value: "3", rowCount: 15 },
    ]);
  });

  it("merges a chain of overlapping codings into one list in every order", () => {
    const columns = [
      _column({
        columnName: "grade",
        counts: { "1": 10, "2": 10, "3": 10, "4": 10 },
      }),
      _column({
        columnName: "grade",
        counts: { "4": 10, "5": 10 },
        datasetId: ERIE_ID,
      }),
      _column({
        columnName: "grade",
        counts: { "5": 10, "6": 10, "7": 10, "8": 10 },
        datasetId: ERIE_ID,
      }),
    ];
    const orders = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    const listsByOrder = orders.map((order) => {
      const ordered = order.flatMap((index) => {
        return columns[index] ?? [];
      });
      const { codeLists } = getCodingsFromProposal({
        entries: [
          _entry({ name: "grade", kind: "categorical", columns: ordered }),
        ],
      });
      return codeLists.map((codeList) => {
        return codeList.values
          .map((item) => {
            return item.value;
          })
          .sort()
          .join("/");
      });
    });
    expect(new Set(listsByOrder.flat())).toEqual(new Set(["1/2/3/4/5/6/7/8"]));
    expect(
      listsByOrder.map((lists) => {
        return lists.length;
      }),
    ).toEqual([1, 1, 1, 1, 1, 1]);
  });
});
