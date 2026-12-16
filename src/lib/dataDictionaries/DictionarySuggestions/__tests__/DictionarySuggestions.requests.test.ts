import { describe, expect, it, vi } from "vitest";
import {
  buildDictionarySuggestionsMessages,
  DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH,
  DictionarySuggestionsRequestSchema,
  getDictionarySuggestionsMaxTokens,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import { uuid } from "$/lib/uuid";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import {
  BRONX_ID,
  ERIE_ID,
  getFirstCodeList,
  makeTestColumnProfile,
} from "@/lib/dataDictionaries/DictionarySuggestions/__tests__/DictionarySuggestions.fixtures";
import { DictionarySuggestions } from "@/lib/dataDictionaries/DictionarySuggestions/DictionarySuggestions";
import { OFFLINE_CHAT_CONTEXT_WINDOW_SIZE } from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/offlineChatContextWindow";
import type { DictionarySuggestionsRequest } from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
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

describe("DictionarySuggestions requests", () => {
  it("cuts a shared list's long name so the route's schema takes the request", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("vax_status", ["Y", "N"]),
      makeTestColumnProfile("county", ["Y", "N"]),
    ]);
    expect(proposal.entries).toHaveLength(2);
    const codeList = {
      ...getFirstCodeList(proposal),
      name: "n".repeat(300),
      entryKeys: proposal.entries.map((entry) => {
        return entry.key;
      }),
    };
    const request = DictionarySuggestions.makeLabelsRequestFromCodeList({
      proposal,
      codeList,
      locale: "en",
      model: "online",
    });
    expect(request?.task === "labels" && request.column.name).toHaveLength(200);
    expect(DictionarySuggestionsRequestSchema.safeParse(request).success).toBe(
      true,
    );
  });

  it("asks for one list's labels with the entry's names and codes", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("GENDER", ["1", "2", "9"]),
      makeTestColumnProfile("sex", ["M", "F", "U"], ERIE_ID),
    ]);
    const request = DictionarySuggestions.makeLabelsRequestFromCodeList({
      proposal,
      codeList: getFirstCodeList(proposal),
      locale: "en",
      model: "online",
    });
    expect(request).toEqual({
      task: "labels",
      locale: "en",
      column: {
        name: "gender",
        otherNames: ["GENDER", "sex"],
        kind: "categorical",
        values: ["1", "2", "9"],
      },
    });
  });

  it("never sends the values of a column named after a person", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("first_name", ["Ana", "Luis"]),
    ]);
    expect(
      DictionarySuggestions.makeLabelsRequestFromCodeList({
        proposal,
        codeList: getFirstCodeList(proposal),
        locale: "en",
        model: "online",
      }),
    ).toBeUndefined();
  });

  it("asks for meaning matches only across two or more datasets", () => {
    const single = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("vax_status", ["U", "P", "F"]),
      makeTestColumnProfile("case_id", undefined),
    ]);
    expect(
      DictionarySuggestions.makeMatchesRequestFromProposal({
        proposal: single,
        locale: "en",
        model: "online",
      }),
    ).toBeUndefined();
  });

  it("sends codes for coded entries only when asking for matches", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("vax_status", ["U", "P", "F"]),
      makeTestColumnProfile("case_id", undefined),
      makeTestColumnProfile("mmr_status", ["0", "1", "2"], ERIE_ID),
    ]);
    const request = DictionarySuggestions.makeMatchesRequestFromProposal({
      proposal,
      locale: "en",
      model: "online",
    });
    const valuesByName =
      request?.task === "matches"
        ? Object.fromEntries(
            request.columns.map((column) => {
              return [column.name, column.values];
            }),
          )
        : {};
    expect(valuesByName).toEqual({
      vax_status: ["U", "P", "F"],
      case_id: [],
      mmr_status: ["0", "1", "2"],
    });
  });

  it("drops columns from a matches request until the route would take it", () => {
    const profiles = Array.from({ length: 300 }, (_item, index) => {
      const datasetId = index % 2 === 0 ? BRONX_ID : ERIE_ID;
      const codes = Array.from({ length: 12 }, (_code, codeIndex) => {
        return `${"x".repeat(30)}_${index}_${codeIndex}`;
      });
      return makeTestColumnProfile(
        `coded_column_number_${index}`,
        codes,
        datasetId,
      );
    });
    const request = DictionarySuggestions.makeMatchesRequestFromProposal({
      proposal: DictionaryProposal.fromColumnProfiles(profiles),
      locale: "en",
      model: "online",
    });
    expect(
      request && DictionarySuggestionsRequestSchema.safeParse(request).success,
    ).toBe(true);
  });

  it("sends no codes for a column that has one over the schema's limit", () => {
    const longCode = "x".repeat(DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH + 1);
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("vax_status", ["U", longCode]),
      makeTestColumnProfile("mmr_status", ["0", "1"], ERIE_ID),
    ]);
    const request = DictionarySuggestions.makeMatchesRequestFromProposal({
      proposal,
      locale: "en",
      model: "online",
    });
    expect(
      request && DictionarySuggestionsRequestSchema.safeParse(request).success,
    ).toBe(true);
    const valuesByName =
      request?.task === "matches"
        ? Object.fromEntries(
            request.columns.map((column) => {
              return [column.name, column.values];
            }),
          )
        : {};
    expect(valuesByName).toEqual({
      vax_status: [],
      mmr_status: ["0", "1"],
    });
  });

  it("asks for no labels when a code is over the schema's limit", () => {
    const proposal = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("vax_status", [
        "U",
        "x".repeat(DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH + 1),
      ]),
    ]);
    expect(
      DictionarySuggestions.makeLabelsRequestFromCodeList({
        proposal,
        codeList: getFirstCodeList(proposal),
        locale: "en",
        model: "online",
      }),
    ).toBeUndefined();
  });

  it("keeps codes back when the identifying name is past the 50th other name", () => {
    const seed = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("status_0", ["Y", "N"]),
      makeTestColumnProfile("case_id", undefined, ERIE_ID),
    ]);
    // One entry that goes by 51 other names, the last of them identifying.
    const columns = Array.from({ length: 52 }, (_item, index) => {
      return makeTestColumnProfile(
        index === 51 ? "status_name" : `status_${index}`,
        ["Y", "N"],
        uuid<Dataset.Id>(),
      );
    });
    const proposal = {
      ...seed,
      entries: [{ ...seed.entries[0]!, columns }, seed.entries[1]!],
    };
    const request = DictionarySuggestions.makeMatchesRequestFromProposal({
      proposal,
      locale: "en",
      model: "online",
    });
    const sentValues =
      request?.task === "matches"
        ? request.columns[0]?.values
        : ["not a matches request"];
    expect(sentValues).toEqual([]);
  });
});

function _smallUniqueColumn(columnName: string): ColumnProfile.T {
  const codes = Array.from({ length: 15 }, (_code, index) => {
    return `${columnName}-${index}`;
  });
  return {
    ...makeTestColumnProfile(columnName, codes),
    rowCount: 15,
    nonNullCount: 15,
    distinctCount: 15,
  };
}

function _sentValuesOfMatches(
  request: DictionarySuggestionsRequest | undefined,
): string[] {
  return request?.task === "matches"
    ? request.columns.flatMap((column) => {
        return column.values;
      })
    : ["not a matches request"];
}

describe("DictionarySuggestions on a column that is unique per row", () => {
  it("never sends a small line list's unique column, however its kind is set", () => {
    const seed = DictionaryProposal.fromColumnProfiles([
      _smallUniqueColumn("specimen"),
      makeTestColumnProfile("vax_status", ["Y", "N"], ERIE_ID),
    ]);
    const patient = seed.entries.find((entry) => {
      return entry.name === "specimen";
    })!;
    expect(patient.kind).not.toBe("categorical");
    const asked = DictionarySuggestions.makeMatchesRequestFromProposal({
      proposal: seed,
      locale: "en",
      model: "online",
    });
    expect(_sentValuesOfMatches(asked)).toEqual(["Y", "N"]);
    const edited = {
      ...seed,
      entries: seed.entries.map((entry) => {
        return entry === patient
          ? { ...entry, kind: "categorical" as const }
          : entry;
      }),
    };
    const askedAfterEdit = DictionarySuggestions.makeMatchesRequestFromProposal(
      { proposal: edited, locale: "en", model: "online" },
    );
    expect(_sentValuesOfMatches(askedAfterEdit)).toEqual(["Y", "N"]);
  });

  it("blocks a unique column's labels even after its kind is set to categorical", () => {
    const seed = DictionaryProposal.fromColumnProfiles([
      _smallUniqueColumn("specimen"),
    ]);
    const proposal = {
      ...seed,
      entries: seed.entries.map((entry) => {
        return { ...entry, kind: "categorical" as const };
      }),
    };
    const codeList = {
      key: "specimen",
      name: "specimen",
      isOrdered: false,
      entryKeys: proposal.entries.map((entry) => {
        return entry.key;
      }),
      values: [{ value: "specimen-0", rowCount: 1 }],
    };
    expect(
      DictionarySuggestions.getLabelsBlockReason({
        proposal,
        codeList,
        locale: "en",
        model: "online",
      }),
    ).toBe("personal");
  });
});

/** A pessimistic estimate: three characters per token, plus the reply. */
function _estimateOnDeviceTokens(
  request: Readonly<DictionarySuggestionsRequest>,
): number {
  const characters = buildDictionarySuggestionsMessages(request).reduce(
    (total, message) => {
      return total + message.content.length;
    },
    0,
  );
  return Math.ceil(characters / 3) + getDictionarySuggestionsMaxTokens(request);
}

describe("DictionarySuggestions requests on the offline model", () => {
  it("drops codes before columns so a matches request fits the context window", () => {
    const profiles = Array.from({ length: 60 }, (_item, index) => {
      const codes = Array.from({ length: 12 }, (_code, codeIndex) => {
        return `${"x".repeat(30)}_${index}_${codeIndex}`;
      });
      return makeTestColumnProfile(
        `coded_column_number_${index}`,
        codes,
        index % 2 === 0 ? BRONX_ID : ERIE_ID,
      );
    });
    const proposal = DictionaryProposal.fromColumnProfiles(profiles);
    const online = DictionarySuggestions.makeMatchesRequestFromProposal({
      proposal,
      locale: "en",
      model: "online",
    });
    const onDevice = DictionarySuggestions.makeMatchesRequestFromProposal({
      proposal,
      locale: "en",
      model: "on_device",
    });
    expect(online && _estimateOnDeviceTokens(online)).toBeGreaterThan(
      OFFLINE_CHAT_CONTEXT_WINDOW_SIZE,
    );
    expect(onDevice && _estimateOnDeviceTokens(onDevice)).toBeLessThanOrEqual(
      OFFLINE_CHAT_CONTEXT_WINDOW_SIZE,
    );
    expect(onDevice?.task === "matches" && onDevice.columns).toHaveLength(60);
  });

  it("asks for no labels when the list cannot fit the context window", () => {
    const seed = DictionaryProposal.fromColumnProfiles([
      makeTestColumnProfile("status_0", ["Y", "N"]),
    ]);
    // One entry that goes by 50 other names of 190 characters each.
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
    // A code list of 50 codes, 150 characters each.
    const codeList = {
      ...getFirstCodeList(proposal),
      values: Array.from({ length: 50 }, (_code, index) => {
        return { value: `${"c".repeat(150)}_${index}`, rowCount: 1 };
      }),
    } as DictionaryProposal.CodeList;
    const options = { proposal, codeList, locale: "en" };
    expect(
      DictionarySuggestions.makeLabelsRequestFromCodeList({
        ...options,
        model: "online",
      }),
    ).toBeDefined();
    expect(
      DictionarySuggestions.makeLabelsRequestFromCodeList({
        ...options,
        model: "on_device",
      }),
    ).toBeUndefined();
  });
});
