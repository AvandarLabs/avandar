import { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import { compileCrosswalk } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  CrosswalkDraftLayout,
  CrosswalkDraftMapping,
  CrosswalkDraftT,
} from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft.types";

/** Kings columns available to compile crosswalk tests. */
export const KINGS_COLUMNS = ["CaseNo", "GENDER"];
/** Queens columns available to compile crosswalk tests. */
export const QUEENS_COLUMNS = ["case_id", "sex", "full_name"];

function _dataset({
  id,
  name,
  columnNames,
}: {
  id: string;
  name: string;
  columnNames: readonly string[];
}): CrosswalkLayout.Dataset {
  return {
    id: id as Dataset.Id,
    name,
    columns: columnNames.map((columnName) => {
      return { name: columnName, dataType: "varchar" as const };
    }),
  };
}

const DATASETS = [
  _dataset({
    id: "dataset-k1",
    name: "Kings 2026-03",
    columnNames: KINGS_COLUMNS,
  }),
  _dataset({
    id: "dataset-k2",
    name: "Kings 2026-04",
    columnNames: KINGS_COLUMNS,
  }),
  _dataset({
    id: "dataset-q1",
    name: "Queens 2026-03",
    columnNames: QUEENS_COLUMNS,
  }),
  _dataset({
    id: "dataset-b1",
    name: "Bronx 2026-03",
    columnNames: ["CaseNo", "GENDER", "county"],
  }),
];
/** Datasets by ID available to compile crosswalk tests. */
export const DATASETS_BY_ID = new Map(
  DATASETS.map((dataset) => {
    return [dataset.id as string, dataset] as const;
  }),
);

function _pair({
  code,
  label,
}: {
  code: string;
  label: string;
}): DataDictionaryCodeList.Pair {
  return { code, label, acceptedSpellings: [], isMissing: false };
}

/** Sex 129 available to compile crosswalk tests. */
export const SEX_129 = {
  /** ID used by the compile crosswalk test assertions. */
  id: "list-129" as DataDictionaryCodeList.Id,
  /** Name used by the compile crosswalk test assertions. */
  name: "Sex (1/2/9)",
  /** Pairs used by the compile crosswalk test assertions. */
  pairs: [
    _pair({ code: "1", label: "Male" }),
    _pair({ code: "2", label: "Female" }),
    _pair({ code: "9", label: "Unknown" }),
  ],
};
/** Sex mfu available to compile crosswalk tests. */
export const SEX_MFU = {
  /** ID used by the compile crosswalk test assertions. */
  id: "list-mfu" as DataDictionaryCodeList.Id,
  /** Name used by the compile crosswalk test assertions. */
  name: "Sex (M/F/U)",
  /** Pairs used by the compile crosswalk test assertions. */
  pairs: [
    _pair({ code: "M", label: "Male" }),
    _pair({ code: "F", label: "Female" }),
    _pair({ code: "U", label: "Unknown" }),
  ],
};
/** Entry sex available to compile crosswalk tests. */
export const ENTRY_SEX: DictionaryMatch.Entry = {
  dictionaryId: "dict-nys" as DataDictionary.Id,
  dictionaryRank: 0,
  entryId: "entry-sex" as DataDictionaryEntry.Id,
  entryName: "sex",
  columnNames: [],
  kind: "categorical",
  position: 0,
  codeLists: [SEX_129, SEX_MFU],
};
/** Entries by ID available to compile crosswalk tests. */
export const ENTRIES_BY_ID = new Map([
  [ENTRY_SEX.entryId as string, ENTRY_SEX],
]);

/** Case ID available to compile crosswalk tests. */
export const CASE_ID = "col-case" as CrosswalkColumn.Id;
/** Sex available to compile crosswalk tests. */
export const SEX = "col-sex" as CrosswalkColumn.Id;

/** Builds a test layout fixture. */
export function makeTestLayout(
  id: string,
  columnNames: readonly string[],
  datasetIds: readonly string[],
  changes: Partial<CrosswalkDraftLayout> = {},
): CrosswalkDraftLayout {
  return {
    id: id as CrosswalkLayout.Id,
    key: CrosswalkLayout.buildLayoutKey(columnNames),
    signature: CrosswalkLayout.buildSignature(columnNames),
    columnNames,
    isReference: false,
    status: "review",
    datasetIds: datasetIds as Dataset.Id[],
    ...changes,
  };
}

/** Builds a test mapping fixture. */
export function makeTestMapping(
  fill: CrosswalkMapping.Fill,
  status: CrosswalkMapping.Status = "confirmed",
): CrosswalkDraftMapping {
  return {
    id: "mapping-1" as CrosswalkMapping.Id,
    fill,
    status,
    confidence: undefined,
    reason: undefined,
  };
}

/** Builds a test column fill fixture. */
export function makeTestColumnFill(
  sourceColumn: string,
  codeListId?: DataDictionaryCodeList.Id,
): CrosswalkMapping.Fill {
  return {
    kind: "column",
    sourceColumn,
    convert: undefined,
    codeListId,
    holdsLabels: false,
  };
}

function _makeDefaultDraftColumns(): CrosswalkDraftT["columns"] {
  return [
    {
      id: CASE_ID,
      name: "case_id",
      position: 0,
      dataType: "varchar",
      entryId: undefined,
    },
    {
      id: SEX,
      name: "sex",
      position: 1,
      dataType: "varchar",
      entryId: ENTRY_SEX.entryId,
    },
  ];
}

/** Builds a test crosswalk draft fixture. */
export function makeTestDraft(
  changes: Partial<CrosswalkDraftT> = {},
): CrosswalkDraftT {
  return {
    crosswalkId: "crosswalk-1" as Crosswalk.Id,
    isSaved: true,
    name: "Measles line lists",
    description: undefined,
    codesOutputAs: "labels",
    addsSourceColumn: true,
    outputDatasetId: undefined,
    hiddenLayoutCount: 0,
    columns: _makeDefaultDraftColumns(),
    layouts: [
      makeTestLayout(
        "layout-kings",
        KINGS_COLUMNS,
        ["dataset-k1", "dataset-k2"],
        {
          isReference: true,
          status: "mapped",
        },
      ),
      makeTestLayout("layout-queens", QUEENS_COLUMNS, ["dataset-q1"]),
    ],
    mappings: {
      "layout-kings": {
        [CASE_ID]: makeTestMapping(makeTestColumnFill("CaseNo")),
        [SEX]: makeTestMapping(makeTestColumnFill("GENDER", SEX_129.id)),
      },
      "layout-queens": {
        [CASE_ID]: makeTestMapping(makeTestColumnFill("case_id"), "suggested"),
        [SEX]: makeTestMapping(
          makeTestColumnFill("sex", SEX_MFU.id),
          "suggested",
        ),
      },
    },
    ...changes,
  };
}

/** Compiles a test crosswalk draft against default fixtures. */
export function compileTestDraft(
  draft: CrosswalkDraftT,
): ReturnType<typeof compileCrosswalk> {
  return compileCrosswalk({
    draft,
    datasetsById: DATASETS_BY_ID,
    entriesById: ENTRIES_BY_ID,
  });
}
