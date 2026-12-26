import { describe, expect, it, vi } from "vitest";
import {
  DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH,
  DictionarySuggestionsRequestSchema,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import { uuid } from "$/lib/uuid";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import {
  ERIE_ID,
  getFirstCodeList,
  makeTestColumnProfile,
} from "@/lib/dataDictionaries/DictionarySuggestions/__tests__/DictionarySuggestions.fixtures";
import { DictionarySuggestions } from "@/lib/dataDictionaries/DictionarySuggestions/DictionarySuggestions";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: vi.fn() };
  },
);

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return { PendingAcks: { consumeAckForText: vi.fn() } };
});

describe("DictionarySuggestions.getLabelsBlockReason", () => {
  it("says nothing blocks a list that can be sent", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("GENDER", ["1", "2", "9"]),
    ]);
    expect(
      DictionarySuggestions.getLabelsBlockReason({
        proposal,
        codeList: getFirstCodeList(proposal),
        locale: "en",
        model: "online",
      }),
    ).toBeUndefined();
  });

  it("blames a column that names people", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("first_name", ["Ana", "Luis"]),
    ]);
    expect(
      DictionarySuggestions.getLabelsBlockReason({
        proposal,
        codeList: getFirstCodeList(proposal),
        locale: "en",
        model: "online",
      }),
    ).toBe("personal");
  });

  it("blames a code over the schema's length limit", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("vax_status", [
        "U",
        "x".repeat(DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH + 1),
      ]),
    ]);
    expect(
      DictionarySuggestions.getLabelsBlockReason({
        proposal,
        codeList: getFirstCodeList(proposal),
        locale: "en",
        model: "online",
      }),
    ).toBe("code_too_long");
  });

  it("blames the offline model's window for a list that fits online", () => {
    const seed = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("status_0", ["Y", "N"]),
    ]);
    const columns = Array.from({ length: 51 }, (_item, index) => {
      return makeTestColumnProfile(
        `status_${index}_${"n".repeat(180)}`,
        ["Y", "N"],
        uuid<Dataset.Id>(),
      );
    });
    const proposal = {
      ...seed,
      entries: [{ ...seed.entries[0]!, columns }],
    };
    const codeList = {
      ...getFirstCodeList(proposal),
      values: Array.from({ length: 50 }, (_code, index) => {
        return { value: `${"c".repeat(150)}_${index}`, rowCount: 1 };
      }),
    } as DictionaryProposal.CodeList;
    const options = { proposal, codeList, locale: "en" };
    expect(
      DictionarySuggestions.getLabelsBlockReason({
        ...options,
        model: "online",
      }),
    ).toBeUndefined();
    expect(
      DictionarySuggestions.getLabelsBlockReason({
        ...options,
        model: "on_device",
      }),
    ).toBe("too_large_for_model");
  });
});

describe("DictionarySuggestions.makeMatchesRequestFromColumns", () => {
  it("sends every name, and a coded column's codes, in a request the route takes", () => {
    const request = DictionarySuggestions.makeMatchesRequestFromColumns({
      columns: [
        {
          name: "sex",
          dataType: "varchar",
          profile: makeTestColumnProfile("sex", ["Male", "Female"]),
        },
        {
          name: "GENDER",
          dataType: "varchar",
          profile: makeTestColumnProfile("GENDER", ["1", "2"], ERIE_ID),
        },
        { name: "dob", dataType: "date", profile: undefined },
      ],
      locale: "en",
      model: "online",
    });

    expect(request).toEqual({
      task: "matches",
      locale: "en",
      columns: [
        {
          name: "sex",
          otherNames: [],
          kind: "categorical",
          values: ["Male", "Female"],
        },
        {
          name: "GENDER",
          otherNames: [],
          kind: "categorical",
          values: ["1", "2"],
        },
        { name: "dob", otherNames: [], kind: "date", values: [] },
      ],
    });
    expect(DictionarySuggestionsRequestSchema.safeParse(request).success).toBe(
      true,
    );
  });

  it("names a column with no profile by its type, and sends none of its values", () => {
    const request = DictionarySuggestions.makeMatchesRequestFromColumns({
      columns: [
        { name: "age_mo", dataType: "bigint", profile: undefined },
        { name: "notes", dataType: "varchar", profile: undefined },
      ],
      locale: "en",
      model: "online",
    });

    expect(
      request?.task === "matches"
        ? request.columns.map((column) => {
            return [column.kind, column.values];
          })
        : undefined,
    ).toEqual([
      ["number", []],
      ["text", []],
    ]);
  });

  it("never sends the codes of a column named after a person", () => {
    const request = DictionarySuggestions.makeMatchesRequestFromColumns({
      columns: [
        {
          name: "guardian_relation",
          dataType: "varchar",
          profile: makeTestColumnProfile("guardian_relation", ["M", "F"]),
        },
        {
          name: "sex",
          dataType: "varchar",
          profile: makeTestColumnProfile("sex", ["M"]),
        },
      ],
      locale: "en",
      model: "online",
    });

    expect(
      request?.task === "matches" ? request.columns[0]?.values : [],
    ).toEqual([]);
  });

  it("sends no codes for a column with one over the schema's limit", () => {
    const longCode = "x".repeat(DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH + 1);
    const request = DictionarySuggestions.makeMatchesRequestFromColumns({
      columns: [
        {
          name: "status",
          dataType: "varchar",
          profile: makeTestColumnProfile("status", ["a", longCode]),
        },
        { name: "sex", dataType: "varchar", profile: undefined },
      ],
      locale: "en",
      model: "online",
    });

    expect(
      request?.task === "matches" ? request.columns[0]?.values : [],
    ).toEqual([]);
  });

  it("leaves out a column whose name the schema would refuse", () => {
    const request = DictionarySuggestions.makeMatchesRequestFromColumns({
      columns: [
        { name: "a".repeat(201), dataType: "varchar", profile: undefined },
        { name: "dob", dataType: "date", profile: undefined },
        { name: "birth_date", dataType: "date", profile: undefined },
      ],
      locale: "en",
      model: "online",
    });

    expect(
      request?.task === "matches"
        ? request.columns.map((column) => {
            return column.name;
          })
        : [],
    ).toEqual(["dob", "birth_date"]);
  });

  it("asks nothing with fewer than two columns", () => {
    expect(
      DictionarySuggestions.makeMatchesRequestFromColumns({
        columns: [{ name: "dob", dataType: "date", profile: undefined }],
        locale: "en",
        model: "online",
      }),
    ).toBeUndefined();
  });
});

describe("DictionarySuggestions.makeDescribeRequestFromEntry", () => {
  function _entryOf({
    columnName,
    codes,
    description = "",
  }: {
    columnName: string;
    codes: readonly string[] | undefined;
    description?: string;
  }): DictionaryProposal.Entry {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile(columnName, codes),
    ]);
    const [entry] = proposal.entries;
    if (!entry) {
      throw new Error("The proposal has no entries.");
    }
    return DictionaryProposal.setEntryDescription(
      { entries: [entry] },
      { entryKey: entry.key, description },
    ).entries[0]!;
  }

  it("asks about an entry with no value list from its name, kind, and dataset", () => {
    const entry = {
      ..._entryOf({ columnName: "clinic_notes", codes: undefined }),
      kind: "text" as const,
    };
    const request = DictionarySuggestions.makeDescribeRequestFromEntry({
      entry,
      locale: "es",
    });
    expect(request).toEqual({
      task: "describe",
      locale: "es",
      column: {
        name: "clinic_notes",
        otherNames: [],
        kind: "text",
        values: [],
      },
      datasetNames: ["Bronx"],
      description: "",
    });
    expect(DictionarySuggestionsRequestSchema.safeParse(request).success).toBe(
      true,
    );
  });

  it("sends what the user wrote as the existing description", () => {
    const entry = _entryOf({
      columnName: "clinic_notes",
      codes: undefined,
      description: "Nurse notes at intake",
    });
    const request = DictionarySuggestions.makeDescribeRequestFromEntry({
      entry,
      locale: "en",
    });
    expect(request.task === "describe" && request.description).toBe(
      "Nurse notes at intake",
    );
  });

  it("sends no existing description when the text is an earlier suggestion", () => {
    const entry = DictionaryProposal.suggestEntryDescription(
      { entries: [_entryOf({ columnName: "clinic_notes", codes: undefined })] },
      {
        entryKey: _entryOf({ columnName: "clinic_notes", codes: undefined })
          .key,
        description: "An earlier suggestion",
      },
    ).entries[0]!;
    expect(entry.isDescriptionSuggested).toBe(true);
    const request = DictionarySuggestions.makeDescribeRequestFromEntry({
      entry,
      locale: "en",
    });
    expect(request.task === "describe" && request.description).toBe("");
  });

  it("cuts a very long existing description to what the route takes", () => {
    const entry = _entryOf({
      columnName: "clinic_notes",
      codes: undefined,
      description: "n".repeat(5000),
    });
    const request = DictionarySuggestions.makeDescribeRequestFromEntry({
      entry,
      locale: "en",
    });
    expect(request.task === "describe" && request.description).toHaveLength(
      2000,
    );
    expect(DictionarySuggestionsRequestSchema.safeParse(request).success).toBe(
      true,
    );
  });

  it("sends a coded entry's first values, so the model sees what it holds", () => {
    const entry = _entryOf({ columnName: "GENDER", codes: ["1", "2", "9"] });
    const request = DictionarySuggestions.makeDescribeRequestFromEntry({
      entry,
      locale: "en",
    });
    expect(request.task === "describe" && request.column.values).toEqual([
      "1",
      "2",
      "9",
    ]);
  });

  it("withholds the values of an entry named after a person but still asks", () => {
    const entry = _entryOf({
      columnName: "first_name",
      codes: ["Ana", "Luis"],
    });
    const request = DictionarySuggestions.makeDescribeRequestFromEntry({
      entry,
      locale: "en",
    });
    expect(request.task === "describe" && request.column.values).toEqual([]);
    expect(request.task === "describe" && request.column.name).toBe(
      "first_name",
    );
  });
});
