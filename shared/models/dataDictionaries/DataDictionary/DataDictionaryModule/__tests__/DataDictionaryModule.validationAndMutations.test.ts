import { describe, expect, it } from "vitest";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary.ts";
import {
  makeEntryDraft,
  makeListDraft,
  makePair,
} from "$/models/dataDictionaries/DataDictionary/DataDictionaryModule/__tests__/DataDictionaryModule.fixtures.ts";

describe("DataDictionary.findDraftIssues", () => {
  it("returns nothing for a valid draft", () => {
    const list = makeListDraft();
    const draft = {
      codeLists: [list],
      entries: [
        makeEntryDraft({ codings: [{ codeListId: list.id, isPrimary: true }] }),
      ],
    };
    expect(DataDictionary.findDraftIssues(draft)).toEqual([]);
  });

  it("flags blank and duplicate entry names ignoring case and spaces", () => {
    const blank = makeEntryDraft({ name: "  " });
    const first = makeEntryDraft({ name: "sex" });
    const second = makeEntryDraft({ name: " SEX " });
    const issues = DataDictionary.findDraftIssues({
      codeLists: [],
      entries: [blank, first, second],
    });
    expect(issues).toEqual([
      { type: "entry_name_required", entryId: blank.id },
      { type: "entry_name_not_unique", entryId: first.id },
      { type: "entry_name_not_unique", entryId: second.id },
    ]);
  });

  it("flags a range whose lowest value is above its highest", () => {
    const age = makeEntryDraft({
      name: "age",
      kind: "number",
      validMin: 120,
      validMax: 0,
    });
    expect(
      DataDictionary.findDraftIssues({ codeLists: [], entries: [age] }),
    ).toEqual([{ type: "entry_range_invalid", entryId: age.id }]);
  });

  it("flags an incomplete pair, a repeated code, and a label reused as a spelling", () => {
    const list = makeListDraft({
      pairs: [
        makePair("1", "Male"),
        makePair("1 ", "Man"),
        {
          code: "2",
          label: "Female",
          acceptedSpellings: ["male"],
          isMissing: false,
        },
        makePair("", "Unknown"),
      ],
    });
    expect(
      DataDictionary.findDraftIssues({ codeLists: [list], entries: [] }),
    ).toEqual([
      { type: "code_not_unique", codeListId: list.id, pairIndex: 0 },
      { type: "code_not_unique", codeListId: list.id, pairIndex: 1 },
      { type: "label_not_unique", codeListId: list.id, pairIndex: 2 },
      { type: "code_pair_incomplete", codeListId: list.id, pairIndex: 3 },
    ]);
  });
});

describe("DataDictionary.findDraftIssues (primary and list name)", () => {
  it("flags a coded entry with codings but no single primary", () => {
    const list = makeListDraft();
    const sex = makeEntryDraft({
      codings: [{ codeListId: list.id, isPrimary: false }],
    });
    expect(
      DataDictionary.findDraftIssues({ codeLists: [list], entries: [sex] }),
    ).toEqual([{ type: "entry_primary_required", entryId: sex.id }]);
  });

  it("flags a code list with a blank name", () => {
    const list = makeListDraft({ name: "   " });
    expect(
      DataDictionary.findDraftIssues({ codeLists: [list], entries: [] }),
    ).toEqual([{ type: "code_list_name_required", codeListId: list.id }]);
  });
});

describe("DataDictionary.findDraftWarnings", () => {
  it("lets a value with a code and no label save, and marks it as needing one", () => {
    const list = makeListDraft({
      pairs: [makePair("1", "Male"), makePair("2", " "), makePair("9", "")],
    });
    const draft = { codeLists: [list], entries: [] };
    expect(DataDictionary.findDraftIssues(draft)).toEqual([]);
    expect(DataDictionary.findDraftWarnings(draft)).toEqual([
      { type: "label_missing", codeListId: list.id, pairIndex: 1 },
      { type: "label_missing", codeListId: list.id, pairIndex: 2 },
    ]);
  });

  it("still refuses a value with no code, and does not also warn about it", () => {
    const list = makeListDraft({ pairs: [makePair("", "")] });
    const draft = { codeLists: [list], entries: [] };
    expect(DataDictionary.findDraftIssues(draft)).toEqual([
      { type: "code_pair_incomplete", codeListId: list.id, pairIndex: 0 },
    ]);
    expect(DataDictionary.findDraftWarnings(draft)).toEqual([]);
  });
});

describe("DataDictionary.removeCodeList", () => {
  it("removes the list and every coding to it, promoting another coding to primary", () => {
    const listA = makeListDraft({ name: "A" });
    const listB = makeListDraft({ name: "B" });
    const sex = makeEntryDraft({
      codings: [
        { codeListId: listA.id, isPrimary: true },
        { codeListId: listB.id, isPrimary: false },
      ],
    });
    const draft = DataDictionary.removeCodeList(
      { codeLists: [listA, listB], entries: [sex] },
      listA.id,
    );
    expect(draft.codeLists).toEqual([listB]);
    expect(draft.entries[0]?.codings).toEqual([
      { codeListId: listB.id, isPrimary: true },
    ]);
  });
});

describe("DataDictionary.setPrimaryCodeList", () => {
  it("makes a list primary, keeps other codings, and clears all codings for none", () => {
    const listA = makeListDraft({ name: "A" });
    const listB = makeListDraft({ name: "B" });
    const sex = makeEntryDraft({
      codings: [{ codeListId: listA.id, isPrimary: true }],
    });
    const draft = { codeLists: [listA, listB], entries: [sex] };

    const withB = DataDictionary.setPrimaryCodeList(draft, {
      entryId: sex.id,
      codeListId: listB.id,
    });
    expect(withB.entries[0]?.codings).toEqual([
      { codeListId: listB.id, isPrimary: true },
      { codeListId: listA.id, isPrimary: false },
    ]);

    const cleared = DataDictionary.setPrimaryCodeList(withB, {
      entryId: sex.id,
      codeListId: undefined,
    });
    expect(cleared.entries[0]?.codings).toEqual([]);
  });
});

describe("DataDictionary.addCodeListForEntry", () => {
  it("adds an empty list named after the entry and makes it the entry's primary", () => {
    const sex = makeEntryDraft({ name: "sex" });
    const { draft, codeListId } = DataDictionary.addCodeListForEntry(
      { codeLists: [], entries: [sex] },
      sex.id,
    );
    expect(draft.codeLists).toHaveLength(1);
    expect(draft.codeLists[0]?.id).toBe(codeListId);
    expect(draft.codeLists[0]?.name).toBe("sex codes");
    expect(draft.entries[0]?.codings).toEqual([
      { codeListId, isPrimary: true },
    ]);
  });
});

describe("DataDictionary.makeNewEntry and makeNewCodeList", () => {
  it("picks names that do not clash with existing ones", () => {
    expect(DataDictionary.makeNewEntry(["new_entry", "NEW_ENTRY_2"]).name).toBe(
      "new_entry_3",
    );
    expect(DataDictionary.makeNewCodeList(["New code list"]).name).toBe(
      "New code list 2",
    );
  });
});

describe("DataDictionary.setOtherCodeLists", () => {
  it("dedupes ids, keeps the primary first, and skips the primary's own id", () => {
    const listA = makeListDraft({ name: "A" });
    const listB = makeListDraft({ name: "B" });
    const listC = makeListDraft({ name: "C" });
    const sex = makeEntryDraft({
      codings: [{ codeListId: listA.id, isPrimary: true }],
    });
    const draft = DataDictionary.setOtherCodeLists(
      { codeLists: [listA, listB, listC], entries: [sex] },
      {
        entryId: sex.id,
        codeListIds: [listB.id, listC.id, listB.id, listA.id],
      },
    );
    expect(draft.entries[0]?.codings).toEqual([
      { codeListId: listA.id, isPrimary: true },
      { codeListId: listB.id, isPrimary: false },
      { codeListId: listC.id, isPrimary: false },
    ]);
  });

  it("promotes the first coding when the entry has no primary", () => {
    const listA = makeListDraft({ name: "A" });
    const listB = makeListDraft({ name: "B" });
    const sex = makeEntryDraft({ codings: [] });
    const draft = DataDictionary.setOtherCodeLists(
      { codeLists: [listA, listB], entries: [sex] },
      { entryId: sex.id, codeListIds: [listA.id, listB.id] },
    );
    expect(draft.entries[0]?.codings).toEqual([
      { codeListId: listA.id, isPrimary: true },
      { codeListId: listB.id, isPrimary: false },
    ]);
  });
});
