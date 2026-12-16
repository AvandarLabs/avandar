// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import { useCrosswalkStaleness } from "@/hooks/crosswalks/useCrosswalkStaleness/useCrosswalkStaleness";
import { renderHook } from "@/test-utils";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const mocks = vi.hoisted(() => {
  return {
    codeLists: undefined as unknown[] | undefined,
    options: undefined as unknown,
  };
});

vi.mock("@/clients/dataDictionaries/DataDictionaryCodeListClient", () => {
  return {
    DataDictionaryCodeListClient: {
      useGetAll: (options: unknown) => {
        mocks.options = options;
        return [mocks.codeLists, false];
      },
    },
  };
});

const LIST_ID = "list-sex" as DataDictionaryCodeList.Id;
const PAIRS: DataDictionaryCodeList.Pair[] = [
  { code: "1", label: "Male", acceptedSpellings: [], isMissing: false },
];

const CROSSWALK_ID = "11111111-1111-4111-8111-111111111111" as Crosswalk.Id;

/** A crosswalk with every field set, embedding the list's current pairs. */
function createCrosswalk(overrides: Partial<Crosswalk.T> = {}): Crosswalk.T {
  return {
    __type: "Crosswalk",
    addsSourceColumn: true,
    codesOutputAs: "labels",
    compiledAt: undefined,
    compiledCodeLists: [
      {
        codeListId: LIST_ID,
        fingerprint: CrosswalkSql.getCodeListFingerprint(PAIRS),
      },
    ],
    createdAt: "2026-01-01T00:00:00.000Z",
    description: undefined,
    id: CROSSWALK_ID,
    name: "Borough line lists",
    outputDatasetId: "22222222-2222-4222-8222-222222222222" as Dataset.Id,
    ownerId: "33333333-3333-4333-8333-333333333333" as Crosswalk.T["ownerId"],
    ownerProfileId:
      "44444444-4444-4444-8444-444444444444" as Crosswalk.T["ownerProfileId"],
    updatedAt: "2026-01-01T00:00:00.000Z",
    workspaceId:
      "55555555-5555-4555-8555-555555555555" as Crosswalk.T["workspaceId"],
    ...overrides,
  };
}

const CROSSWALK = createCrosswalk();

function _render(crosswalk: Crosswalk.T | undefined) {
  return renderHook(() => {
    return useCrosswalkStaleness(crosswalk);
  }).result.current;
}

describe("useCrosswalkStaleness", () => {
  beforeEach(() => {
    mocks.codeLists = [{ id: LIST_ID, pairs: PAIRS }];
    mocks.options = undefined;
  });

  it("reads the embedded lists and finds them unchanged", () => {
    expect(_render(CROSSWALK)).toEqual({ isStale: false, isLoading: false });
    expect(mocks.options).toMatchObject({
      where: { id: { in: [LIST_ID] } },
      useQueryOptions: { enabled: true },
    });
  });

  it("is stale once an embedded list's label changed", () => {
    mocks.codeLists = [
      { id: LIST_ID, pairs: [{ ...PAIRS[0]!, label: "Man" }] },
    ];

    expect(_render(CROSSWALK).isStale).toBe(true);
  });

  it("calls nothing stale while the lists could not be read", () => {
    mocks.codeLists = undefined;

    expect(_render(CROSSWALK).isStale).toBe(false);
  });

  it("calls nothing stale once the combined dataset is gone", () => {
    mocks.codeLists = [
      { id: LIST_ID, pairs: [{ ...PAIRS[0]!, label: "Man" }] },
    ];
    const withoutDataset = createCrosswalk({ outputDatasetId: undefined });

    expect(_render(withoutDataset).isStale).toBe(false);
    expect(mocks.options).toMatchObject({
      useQueryOptions: { enabled: false },
    });
  });

  it("reads nothing without a crosswalk", () => {
    expect(_render(undefined).isStale).toBe(false);
    expect(mocks.options).toMatchObject({
      useQueryOptions: { enabled: false },
    });
  });
});
