import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid.ts";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary.ts";
import {
  DICTIONARY_ID,
  makeEntryDraft,
  makeListDraft,
  NOW,
  WORKSPACE_ID,
} from "$/models/dataDictionaries/DataDictionary/DataDictionaryModule/__tests__/DataDictionaryModule.fixtures.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type { DataDictionaryEntryCoding } from "$/models/dataDictionaries/DataDictionaryEntryCoding/DataDictionaryEntryCoding.ts";

describe("DataDictionary.toDraft", () => {
  it("orders entries by position and puts each entry's primary coding first", () => {
    const listA = uuid<DataDictionaryCodeList.Id>();
    const listB = uuid<DataDictionaryCodeList.Id>();
    const sexId = uuid<DataDictionaryEntry.Id>();
    const entries: DataDictionaryEntry.T[] = [
      Model.make("DataDictionaryEntry", {
        id: uuid<DataDictionaryEntry.Id>(),
        workspaceId: WORKSPACE_ID,
        dictionaryId: DICTIONARY_ID,
        name: "age",
        columnNames: [],
        kind: "number",
        unit: "years",
        validMin: 0,
        validMax: 120,
        description: undefined,
        position: 1,
        createdAt: NOW,
        updatedAt: NOW,
      }),
      Model.make("DataDictionaryEntry", {
        id: sexId,
        workspaceId: WORKSPACE_ID,
        dictionaryId: DICTIONARY_ID,
        name: "sex",
        columnNames: ["GENDER"],
        kind: "categorical",
        unit: undefined,
        validMin: undefined,
        validMax: undefined,
        description: "Sex.",
        position: 0,
        createdAt: NOW,
        updatedAt: NOW,
      }),
    ];
    const codings: DataDictionaryEntryCoding.T[] = [
      Model.make("DataDictionaryEntryCoding", {
        id: uuid<DataDictionaryEntryCoding.Id>(),
        workspaceId: WORKSPACE_ID,
        dictionaryId: DICTIONARY_ID,
        entryId: sexId,
        codeListId: listB,
        isPrimary: false,
        createdAt: NOW,
        updatedAt: NOW,
      }),
      Model.make("DataDictionaryEntryCoding", {
        id: uuid<DataDictionaryEntryCoding.Id>(),
        workspaceId: WORKSPACE_ID,
        dictionaryId: DICTIONARY_ID,
        entryId: sexId,
        codeListId: listA,
        isPrimary: true,
        createdAt: NOW,
        updatedAt: NOW,
      }),
    ];

    const draft = DataDictionary.toDraft({ entries, codeLists: [], codings });

    expect(
      draft.entries.map((entry) => {
        return entry.name;
      }),
    ).toEqual(["sex", "age"]);
    expect(draft.entries[0]?.codings).toEqual([
      { codeListId: listA, isPrimary: true },
      { codeListId: listB, isPrimary: false },
    ]);
    expect(draft.entries[0]?.description).toBe("Sex.");
    expect(draft.entries[1]?.unit).toBe("years");
  });
});

describe("DataDictionary.toDraft coding tiebreak", () => {
  it("orders non-primary codings by code list id", () => {
    const entryId = uuid<DataDictionaryEntry.Id>();
    const listA =
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as DataDictionaryCodeList.Id;
    const listB =
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as DataDictionaryCodeList.Id;
    const entry: DataDictionaryEntry.T = Model.make("DataDictionaryEntry", {
      id: entryId,
      workspaceId: WORKSPACE_ID,
      dictionaryId: DICTIONARY_ID,
      name: "sex",
      columnNames: ["GENDER"],
      kind: "categorical",
      unit: undefined,
      validMin: undefined,
      validMax: undefined,
      description: undefined,
      position: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const codings = [listB, listA].map((codeListId) => {
      return Model.make("DataDictionaryEntryCoding", {
        id: uuid<DataDictionaryEntryCoding.Id>(),
        workspaceId: WORKSPACE_ID,
        dictionaryId: DICTIONARY_ID,
        entryId,
        codeListId,
        isPrimary: false,
        createdAt: NOW,
        updatedAt: NOW,
      });
    });

    const draft = DataDictionary.toDraft({
      entries: [entry],
      codeLists: [],
      codings,
    });

    expect(
      draft.entries[0]?.codings.map((coding) => {
        return coding.codeListId;
      }),
    ).toEqual([listA, listB]);
  });
});

describe("DataDictionary.toDraft ordering", () => {
  it("sorts code lists by name and non-primary codings by code list id", () => {
    const makeList = (name: string): DataDictionaryCodeList.T => {
      return Model.make("DataDictionaryCodeList", {
        id: uuid<DataDictionaryCodeList.Id>(),
        workspaceId: WORKSPACE_ID,
        dictionaryId: DICTIONARY_ID,
        name,
        isOrdered: false,
        pairs: [],
        createdAt: NOW,
        updatedAt: NOW,
      });
    };
    const entryId = uuid<DataDictionaryEntry.Id>();
    const makeCoding = (
      codeListId: DataDictionaryCodeList.Id,
    ): DataDictionaryEntryCoding.T => {
      return Model.make("DataDictionaryEntryCoding", {
        id: uuid<DataDictionaryEntryCoding.Id>(),
        workspaceId: WORKSPACE_ID,
        dictionaryId: DICTIONARY_ID,
        entryId,
        codeListId,
        isPrimary: false,
        createdAt: NOW,
        updatedAt: NOW,
      });
    };
    const zebra = makeList("Zebra");
    const apple = makeList("apple");
    const entry: DataDictionaryEntry.T = Model.make("DataDictionaryEntry", {
      id: entryId,
      workspaceId: WORKSPACE_ID,
      dictionaryId: DICTIONARY_ID,
      name: "sex",
      columnNames: [],
      kind: "categorical",
      unit: undefined,
      validMin: undefined,
      validMax: undefined,
      description: undefined,
      position: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const draft = DataDictionary.toDraft({
      entries: [entry],
      codeLists: [zebra, apple],
      codings: [makeCoding(zebra.id), makeCoding(apple.id)],
    });

    expect(
      draft.codeLists.map((list) => {
        return list.name;
      }),
    ).toEqual(["apple", "Zebra"]);
    const ids = (draft.entries[0]?.codings ?? []).map((coding) => {
      return coding.codeListId;
    });
    expect(ids).toEqual([zebra.id, apple.id].sort());
  });
});

describe("DataDictionary.buildSavePayload", () => {
  it("trims text, numbers positions, and drops codings and number fields that do not apply", () => {
    const list = makeListDraft({
      name: " Sex ",
      pairs: [
        {
          code: " 1 ",
          label: " Male ",
          acceptedSpellings: [" M ", "", "male", "M"],
          isMissing: false,
        },
      ],
    });
    const sex = makeEntryDraft({
      name: " sex ",
      columnNames: [" GENDER ", "", "gender"],
      unit: "years",
      validMin: 0,
      description: "  ",
      codings: [{ codeListId: list.id, isPrimary: true }],
    });
    const notes = makeEntryDraft({
      name: "notes",
      kind: "text",
      codings: [{ codeListId: list.id, isPrimary: true }],
    });

    const payload = DataDictionary.buildSavePayload({
      dictionaryId: DICTIONARY_ID,
      draft: { codeLists: [list], entries: [sex, notes] },
    });

    expect(payload.codeLists[0]).toEqual({
      id: list.id,
      name: "Sex",
      isOrdered: false,
      pairs: [
        {
          code: "1",
          label: "Male",
          acceptedSpellings: ["M"],
          isMissing: false,
        },
      ],
    });
    expect(payload.entries[0]).toEqual({
      id: sex.id,
      name: "sex",
      columnNames: ["GENDER"],
      kind: "categorical",
      unit: undefined,
      validMin: undefined,
      validMax: undefined,
      description: undefined,
      position: 0,
      codings: [{ codeListId: list.id, isPrimary: true }],
    });
    expect(payload.entries[1]?.codings).toEqual([]);
    expect(payload.entries[1]?.position).toBe(1);
  });
});

describe("DataDictionary.parsePastedPairs", () => {
  it("reads one pair per line with =, :, a tab, or a comma, splitting at the first", () => {
    expect(
      DataDictionary.parsePastedPairs(
        "1 = Male\n2: Female\n\n3\tBlack, non-Hispanic\n9, Unknown\nno separator",
      ),
    ).toEqual([
      { code: "1", label: "Male", acceptedSpellings: [], isMissing: false },
      { code: "2", label: "Female", acceptedSpellings: [], isMissing: false },
      {
        code: "3",
        label: "Black, non-Hispanic",
        acceptedSpellings: [],
        isMissing: false,
      },
      { code: "9", label: "Unknown", acceptedSpellings: [], isMissing: false },
      {
        code: "no separator",
        label: "",
        acceptedSpellings: [],
        isMissing: false,
      },
    ]);
  });
});

describe("DataDictionary.toSaveErrorHint", () => {
  it("reads a known hint and ignores anything else", () => {
    expect(DataDictionary.toSaveErrorHint({ hint: "codes_not_unique" })).toBe(
      "codes_not_unique",
    );
    expect(
      DataDictionary.toSaveErrorHint({ hint: "something else" }),
    ).toBeUndefined();
    expect(DataDictionary.toSaveErrorHint(new Error("boom"))).toBeUndefined();
  });
});
