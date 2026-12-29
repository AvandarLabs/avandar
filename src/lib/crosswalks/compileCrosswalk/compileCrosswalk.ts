import { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import { buildCodeListLookups } from "@/lib/crosswalks/buildCodeListLookups/buildCodeListLookups";
import { validateCombineExpression } from "@/lib/crosswalks/validateCombineExpression/validateCombineExpression";
import { getReadColumnNames } from "./getReadColumnNames";
import { splitCrosswalkDatasets } from "./splitCrosswalkDatasets";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type {
  CodeListsById,
  CompileCrosswalkOptions,
  CompileCrosswalkResult,
  CrosswalkProblem,
  LayoutPart,
} from "./compileCrosswalk.types";
import type {
  CrosswalkDraftLayout,
  CrosswalkDraftMapping,
  CrosswalkDraftT,
} from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft.types";

export type {
  CompileCrosswalkResult,
  CrosswalkProblem,
} from "./compileCrosswalk.types";

type CompileOptions = CompileCrosswalkOptions;

function _getFillProblem({
  layout,
  columnId,
  fill,
  codeListsById,
}: {
  layout: CrosswalkDraftLayout;
  columnId: CrosswalkColumn.Id;
  fill: CrosswalkMapping.Fill;
  codeListsById: CodeListsById;
}): CrosswalkProblem | undefined {
  if (
    fill.kind === "expression" &&
    !validateCombineExpression({
      sql: fill.sql,
      columnNames: layout.columnNames,
    }).isValid
  ) {
    return { kind: "invalid_expression", layoutId: layout.id, columnId };
  }
  if (
    fill.kind === "column" &&
    fill.codeListId !== undefined &&
    !codeListsById.has(fill.codeListId)
  ) {
    return { kind: "missing_code_list", layoutId: layout.id, columnId };
  }
  return undefined;
}

/** The layout's mappings for columns the draft still has, by column id. */
function _getLayoutMappings({
  layout,
  draft,
}: {
  layout: CrosswalkDraftLayout;
  draft: CrosswalkDraftT;
}): Array<[string, CrosswalkDraftMapping]> {
  const columnIds = new Set<string>(
    draft.columns.map((column) => {
      return column.id;
    }),
  );
  return Object.entries(draft.mappings[layout.id] ?? {}).filter(
    ([columnId]) => {
      return columnIds.has(columnId);
    },
  );
}

/** The problem each layout fill has, if any, in the layout's column order. */
function _getFillProblems({
  layout,
  fills,
  codeListsById,
}: {
  layout: CrosswalkDraftLayout;
  fills: ReadonlyArray<[string, CrosswalkDraftMapping]>;
  codeListsById: CodeListsById;
}): CrosswalkProblem[] {
  return fills.flatMap(([columnId, mapping]) => {
    const problem = _getFillProblem({
      layout,
      columnId: columnId as CrosswalkColumn.Id,
      fill: mapping.fill,
      codeListsById,
    });
    return problem ? [problem] : [];
  });
}

function _toLayoutPart({
  layout,
  options,
  codeListsById,
}: {
  layout: CrosswalkDraftLayout;
  options: CompileOptions;
  codeListsById: CodeListsById;
}): LayoutPart {
  const fills = _getLayoutMappings({ layout, draft: options.draft });
  const { included, problems } = splitCrosswalkDatasets(
    layout,
    options.datasetsById,
    getReadColumnNames(
      fills.map(([columnId, mapping]) => {
        return [columnId, mapping.fill] as const;
      }),
    ),
  );
  if (included.length === 0) {
    return { sqlLayout: undefined, problems, unconfirmedCount: 0 };
  }
  const fillProblems = _getFillProblems({ layout, fills, codeListsById });
  return {
    sqlLayout: {
      layoutId: layout.id,
      datasets: included.map((dataset) => {
        return { id: dataset.id, name: dataset.name };
      }),
      fillsByColumnId: new Map(
        fills.map(([columnId, mapping]) => {
          return [columnId, mapping.fill] as const;
        }),
      ),
    },
    problems: [...problems, ...fillProblems],
    unconfirmedCount: layout.status === "mapped" ? 0 : included.length,
  };
}

function _getBindings({
  draft,
  entriesById,
}: {
  draft: CrosswalkDraftT;
  entriesById: CompileOptions["entriesById"];
}): Crosswalk.CombinePayload["bindings"] {
  return draft.columns.flatMap((column) => {
    const entry =
      column.entryId === undefined
        ? undefined
        : entriesById.get(column.entryId);
    const primaryList = entry?.codeLists[0];
    if (!entry || !primaryList) {
      return [];
    }
    return [
      {
        columnName: column.name,
        dictionaryId: entry.dictionaryId,
        entryId: entry.entryId,
        codeListId: primaryList.id,
        direction: draft.codesOutputAs === "labels" ? "encode" : "decode",
      },
    ];
  });
}

function _countProblems({
  draft,
  parts,
}: {
  draft: CrosswalkDraftT;
  parts: readonly LayoutPart[];
}): CrosswalkProblem[] {
  const unconfirmedCount = parts.reduce((sum, part) => {
    return sum + part.unconfirmedCount;
  }, 0);
  const skippedCount = draft.layouts
    .filter((layout) => {
      return layout.status === "skipped";
    })
    .reduce((sum, layout) => {
      return sum + layout.datasetIds.length;
    }, 0);
  return [
    ...(unconfirmedCount > 0
      ? [{ kind: "unconfirmed" as const, datasetCount: unconfirmedCount }]
      : []),
    ...(skippedCount > 0
      ? [{ kind: "skipped" as const, datasetCount: skippedCount }]
      : []),
  ];
}

function _compileSql({
  options,
  sqlLayouts,
  codeLists,
}: {
  options: CompileOptions;
  sqlLayouts: readonly CrosswalkSql.Layout[];
  codeLists: CrosswalkSql.CodeLists;
}): CrosswalkSql.Output | undefined {
  try {
    return CrosswalkSql.compile({
      codesOutputAs: options.draft.codesOutputAs,
      sourceColumnName: options.draft.addsSourceColumn
        ? Crosswalk.SOURCE_COLUMN_NAME
        : undefined,
      columns: options.draft.columns,
      layouts: sqlLayouts,
      ...codeLists,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "crosswalk-nothing-to-combine"
    ) {
      return undefined;
    }
    throw error;
  }
}

/** Each layout's part of the SQL, and every problem the layouts report. */
function _compileLayouts({
  options,
  codeListsById,
}: {
  options: CompileOptions;
  codeListsById: CodeListsById;
}): { sqlLayouts: CrosswalkSql.Layout[]; problems: CrosswalkProblem[] } {
  const parts = options.draft.layouts
    .filter((layout) => {
      return layout.status !== "skipped";
    })
    .map((layout) => {
      return _toLayoutPart({ layout, options, codeListsById });
    });
  return {
    sqlLayouts: parts.flatMap((part) => {
      return part.sqlLayout ? [part.sqlLayout] : [];
    }),
    problems: [
      ...parts.flatMap((part) => {
        return part.problems;
      }),
      ..._countProblems({ draft: options.draft, parts }),
    ],
  };
}

/** A fingerprint of each code list the SQL embedded. */
function _getCompiledCodeLists({
  usedCodeListIds,
  codeListsById,
}: {
  usedCodeListIds: readonly string[];
  codeListsById: CodeListsById;
}): Crosswalk.CompiledCodeList[] {
  return usedCodeListIds.flatMap((codeListId) => {
    const codeList = codeListsById.get(codeListId);
    return codeList
      ? [
          {
            codeListId: codeListId as DataDictionaryCodeList.Id,
            fingerprint: CrosswalkSql.getCodeListFingerprint(codeList.pairs),
          },
        ]
      : [];
  });
}

/**
 * Compiles a crosswalk draft into its combined dataset, ready for
 * `rpc_crosswalks__save_combined_dataset`. Use it to preview the combined
 * dataset, list its problems, and build what is saved.
 *
 * Datasets that cannot be stacked are left out and reported as problems.
 * An invalid Combine expression, or nothing left to combine, blocks it.
 */
export function compileCrosswalk(
  options: CompileOptions,
): CompileCrosswalkResult {
  const codeLists = buildCodeListLookups(options.entriesById);
  const { sqlLayouts, problems } = _compileLayouts({
    options,
    codeListsById: codeLists.codeListsById,
  });
  const output = _compileSql({ options, sqlLayouts, codeLists });
  if (output === undefined) {
    return {
      status: "blocked",
      problems: [...problems, { kind: "nothing_to_combine" }],
    };
  }
  if (
    problems.some((problem) => {
      return problem.kind === "invalid_expression";
    })
  ) {
    return { status: "blocked", problems };
  }
  return {
    status: "ready",
    sql: output.sql,
    columns: output.columns,
    bindings: _getBindings({
      draft: options.draft,
      entriesById: options.entriesById,
    }),
    compiledCodeLists: _getCompiledCodeLists({
      usedCodeListIds: output.usedCodeListIds,
      codeListsById: codeLists.codeListsById,
    }),
    includedDatasetIds: sqlLayouts.flatMap((layout) => {
      return layout.datasets.map((dataset) => {
        return dataset.id;
      });
    }),
    problems,
  };
}
