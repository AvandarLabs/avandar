# AVA-366 Column Projection Safety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `getNeededColumnsFromQuery` fail wide (`"all"`) for every dataset a statement names when the statement has a `NATURAL` join, or names two or more datasets and uses any name it cannot pin to exactly one of them.

**Architecture:** One module and its test. `_getSqlColumnsByDatasetId` gains a `NATURAL` check beside the existing `*` check, and a statement naming two or more datasets goes to a new collector that reads only the head of each dotted identifier chain and returns either the narrow sets or `"ambiguous"`, which maps to `"all"` per named dataset. The single-dataset collector is unchanged apart from its name. Two passages of `docs/qetl-architecture.md` follow.

**Tech Stack:** TypeScript, Vitest (node pool), oxlint, oxfmt.

**Spec:** `docs/superpowers/specs/2026-11-30-ava-366-column-projection-safety-design.md` (approved 2026-12-02). Rules R0 to R5 and tests 1 to 17 below refer to it. Q1 (ticket item 1) is No and Q3 (keyword exemptions) is Defer: neither is planned. Q2 keeps R3b, R3d and the `ORDER BY` alias exemption. Q4 is open as decision A5 and gates Task 5 only. Q5 is out of scope.

**Rules to read:** `CLAUDE.md` (scope, red/green TDD, comments describe code, no em dashes), `docs/rules/typescript.md` (`function` keyword, `_` prefix, block-bodied arrows with `return`, functions of 45 lines or fewer, RO-RO with `Readonly<...>` inputs, inline a single-use helper, helpers above their caller, docstrings say what a thing is for), `docs/rules/testing.md` (names state the outcome, one claim per test).

**Branch:** `fix/ava-366-column-projection-safety` in `~/src/worktrees/avandar/ava-366-column-projection-safety`, cut from develop at `0a4aa8a86`. Do not push. No Supabase change, so no `ava supabase switch`. Stage files by path.

**Risk and review:** No task is high risk. The change only widens what a query loads: a bug in it either over-projects (costs bytes) or leaves today's under-projection in place, and the module is pure with full unit coverage.

---

## Verified against the code

- **The heads-only walk is implementable with the existing helper.** `getIdentifierParts` (`src/lib/sql/DuckDbSqlAnalyzer/duckDbSqlIdentifiers.ts`, lines 57-73) reads `identifier (. identifier)*` from `startIndex`. Its recursion (`_getRemainingIdentifierParts`, lines 33-55) extends a chain only when the token after the current one is the `.` symbol and the token after that is an identifier. So token `i` is a continuation exactly when `isSymbolToken({ token: tokens[i - 1], value: "." })` and `tokens[i - 2]?.kind === "identifier"`. The tokenizer (`duckDbSqlTokens.ts`, line 13) emits `.` as a `symbol` token, quoted names as `identifier` tokens with `isQuoted: true`, and digits as `other` tokens, so `1.5` never looks like a chain.
- **`getRelationRefFromTableName`** (`duckDbSqlIdentifiers.ts`, lines 19-26) lowercases the name and calls `RelationRef.fromTableName`: `concept_<uuid>` gives `{ kind: "concept" }`, a bare UUID gives `{ kind: "dataset" }`, anything else `undefined`. R3b and R3d use `?.kind === "concept"`.
- **The analyzer already dedupes S.** A self-join (`FROM "A" AS p JOIN "A" AS c`) reports one dataset relation, so `sqlDatasetIds.length < 2` is the single-dataset test.
- **The consumer needs no change.** `_getNeededParquetColumnsForQuery` in `src/clients/qetl/QueryMediator/queryRunner.ts` (lines 83-108) spreads the inferred map, then the caller's `neededColumnsByDatasetId`, and a missing key already defaults to `"all"`. The return shape is unchanged.
- **Today's outputs** (run on this branch, `A` = `aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa`, `B` = `bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb`): P1 to P7 match the spec's table exactly. A prototype of the code below passed all 26 tests, `tsc`, oxlint and oxfmt; today's code passes the 10 existing tests and tests 11 to 16, and fails tests 1 to 10.

## Deviations from the spec

1. **Continuation test is one token stricter than the spec's wording.** The spec calls any token directly after a `.` a continuation. The plan also requires an identifier before the `.`, which is exactly when `getIdentifierParts` extends a chain. A name after `(...).` is then read as a head and fails wide instead of being skipped.
2. **A statement naming zero datasets also stays on the single-dataset collector** (`sqlDatasetIds.length < 2`). The spec only names |S| = 1. Both collectors give `{}` for an empty S, so behavior is unchanged either way, and this keeps concept-only statements on today's code path.
3. **Test 9 adds dataset-qualified names.** With only alias-qualified names (`SELECT a."id", b."zone" FROM "A" a JOIN "B" b ...`), each dataset has zero attributed names and is already `"all"` today, so the spec's shape is green before the change. The plan's SQL adds `"A"."name"` and `"B"."zone"`, which today gives A `["name"]`, B `["zone"]`.
4. **Test 8's CTE body reads a bare `"aid"`,** so the test shows a column dropped today (A `["id"]`, B `["zone"]`), not only a set that changes.
5. **Test grouping.** Tests 15 and 16 are single-dataset, and test 6 (P7) names one dataset, so they sit outside `describe("multi-dataset statements")`: 15 and 16 at the top level, 5 and 6 in `describe("NATURAL joins")`.
6. **`_collectSqlColumns` is renamed `_collectSingleDatasetColumns`** as part of the split the spec describes. Its body does not change.
7. **Section 6's new wording neither confirms nor retracts the alias-without-`AS` failure,** so Task 4 stays accurate whether or not Task 5 runs.

## File map

| Task | Files |
| --- | --- |
| 1. Pins | `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.test.ts` |
| 2. `NATURAL` | the test above, `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.ts` |
| 3. Multi-dataset | the same two files |
| 4. Docs | `docs/qetl-architecture.md` (also commits the spec and this plan) |
| 5. Docs, conditional on A5 | `docs/qetl-architecture.md` |

Order: 1, 2, 3, 4, then 5 only if A5 is yes. Tasks 1 to 3 share files and must run in order.

## Commands

| Purpose | Command |
| --- | --- |
| Focused tests | `pnpm vitest run getNeededColumnsFromQuery` |
| Typecheck (per task) | `pnpm exec tsc -b --noEmit` |
| Lint and format (per task) | `pnpm exec oxlint --report-unused-disable-directives-severity=error src/clients/qetl/QueryMediator/getNeededColumnsFromQuery` and `pnpm exec oxfmt --ignore-path .oxfmtignore --check src/clients/qetl/QueryMediator/getNeededColumnsFromQuery` |
| Full tests | `pnpm test:frontend` |
| Strict lint | `pnpm lint` |
| Full typecheck | `pnpm type-check` |
| Executed consumer | `pnpm test:executed perPeriodConceptQuery` |

The focused command passes on the untouched baseline (10 tests). Never run two of these at once in this worktree.

---

### Task 1: Pin today's narrow results (tests 11 to 17)

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.test.ts`

These pass today and must keep passing. Writing them first proves the baseline before Task 3 changes the code they guard.

- [ ] **Step 1: Add the shared constants.** Directly below `const CONCEPT_ID = ...` (line 12), add:

```ts
const B_DATASET_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
const A_TABLE = `"${DATASET_ID}"`;
const B_TABLE = `"${B_DATASET_ID}"`;
const CONCEPT_TABLE = `"concept_${CONCEPT_ID}"`;
```

- [ ] **Step 2: Add the two-dataset helper.** Directly below the `CONCEPT_PLAN` constant (after line 32), add:

```ts
/** Needed columns for SQL over datasets A and B, with no concept relations. */
function _getTwoDatasetNeededColumns(
  rawSql: string,
): ReturnType<typeof getNeededColumnsFromQuery> {
  return getNeededColumnsFromQuery({
    rawSql,
    datasetIds: [DATASET_ID, B_DATASET_ID],
    conceptRelations: [],
  });
}
```

- [ ] **Step 3: Add the pins.** Inside `describe("getNeededColumnsFromQuery", ...)`, after the last existing test (`fails wide when an alias is referenced outside ORDER BY`) and before the describe's closing `});`, add:

```ts
  it("reads columns qualified by a single dataset's AS alias", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql: `SELECT t."id", t."name" FROM ${A_TABLE} AS t`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["id", "name"] });
  });

  it("keeps a single-dataset self-join narrow", () => {
    expect(
      getNeededColumnsFromQuery({
        rawSql:
          `SELECT p."id", c."name" FROM ${A_TABLE} AS p ` +
          `JOIN ${A_TABLE} AS c ON c."pid" = p."id"`,
        datasetIds: [DATASET_ID],
        conceptRelations: [],
      }),
    ).toEqual({ [DATASET_ID]: ["id", "name", "pid"] });
  });

  describe("multi-dataset statements", () => {
    it("keeps narrow sets when every name is dataset-qualified", () => {
      // Reading the `"id"` in `"A"."id"` as a bare name of its own would
      // mark this statement ambiguous and widen both datasets.
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", ${B_TABLE}."zone" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["id", "zone"] });
    });

    it("keeps narrow sets for a fully qualified correlated subquery", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id" FROM ${A_TABLE} WHERE EXISTS (SELECT 1 ` +
            `FROM ${B_TABLE} WHERE ${B_TABLE}."aid" = ${A_TABLE}."id")`,
        ),
      ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["aid"] });
    });

    it("keeps narrow sets when ORDER BY names a select-list alias", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."zone", SUM(${B_TABLE}."cases") AS total ` +
            `FROM ${A_TABLE} JOIN ${B_TABLE} ` +
            `ON ${A_TABLE}."id" = ${B_TABLE}."aid" ` +
            `GROUP BY ${A_TABLE}."zone" ORDER BY total DESC`,
        ),
      ).toEqual({
        [DATASET_ID]: ["id", "zone"],
        [B_DATASET_ID]: ["aid", "cases"],
      });
    });

    it("keeps narrow sets when a concept view's columns are qualified by its table name", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", ${B_TABLE}."zone", ${CONCEPT_TABLE}."age" ` +
            `FROM ${A_TABLE} JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id" ` +
            `JOIN ${CONCEPT_TABLE} ` +
            `ON ${CONCEPT_TABLE}."external_id" = ${A_TABLE}."id"`,
        ),
      ).toEqual({ [DATASET_ID]: ["id"], [B_DATASET_ID]: ["id", "zone"] });
    });
  });
```

- [ ] **Step 4: Run the pins.**

Run: `pnpm vitest run getNeededColumnsFromQuery`
Expected: PASS, `Tests  16 passed (16)`. A failure here means the baseline differs from the spec: stop and report, do not adjust the expectations.

- [ ] **Step 5: Typecheck, lint, format.** Run the three per-task commands from the Commands table. Expected: no errors, no format issues.

- [ ] **Step 6: Commit.**

```bash
git add src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.test.ts
git commit -m "test(qetl): pin narrow column inference for qualified multi-dataset SQL"
```

---

### Task 2: Fail wide on any `NATURAL` join (tests 5 and 6, rule R1)

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.test.ts`
- Modify: `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.ts:331-347,367-373`

- [ ] **Step 1: Write the failing tests.** In the test file, directly below `const CONCEPT_TABLE = ...`, add:

```ts
const BOTH_DATASETS_ALL = { [DATASET_ID]: "all", [B_DATASET_ID]: "all" };
```

Then, inside `describe("getNeededColumnsFromQuery", ...)`, after the closing `});` of `describe("multi-dataset statements", ...)`, add:

```ts
  describe("NATURAL joins", () => {
    it("widens both datasets joined by NATURAL JOIN", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."x", ${B_TABLE}."y" FROM ${A_TABLE} ` +
            `NATURAL JOIN ${B_TABLE}`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens a dataset NATURAL JOINed to a concept view", () => {
      expect(
        getNeededColumnsFromQuery({
          rawSql: `SELECT "x" FROM ${A_TABLE} NATURAL JOIN ${CONCEPT_TABLE}`,
          datasetIds: [DATASET_ID],
          conceptRelations: [],
        }),
      ).toEqual({ [DATASET_ID]: "all" });
    });
  });
```

- [ ] **Step 2: Run them to see them fail.**

Run: `pnpm vitest run getNeededColumnsFromQuery`
Expected: FAIL, `Tests  2 failed | 16 passed (18)`. Both failures are `AssertionError: expected { ... } to deeply equal { ... }`: the first receives A `["x"]`, B `["y"]`; the second receives A `["concept_cccccccc-3333-4333-8333-cccccccccccc", "x"]`.

- [ ] **Step 3: Implement.** In `getNeededColumnsFromQuery.ts`, replace the star check inside `_getSqlColumnsByDatasetId`:

```ts
  const tokens = getSqlTokens(rawSql);
  if (_selectListHasStar(tokens)) {
```

with:

```ts
  const tokens = getSqlTokens(rawSql);
  // A `NATURAL` join matches on every column its two sides share, and the
  // SQL names none of them, so like `*` it reads columns no name reveals.
  if (
    _selectListHasStar(tokens) ||
    tokens.some((token) => {
      return isKeywordToken({ token, keywords: "NATURAL" });
    })
  ) {
```

`isKeywordToken` ignores quoted identifiers, so a column written `"natural"` does not trigger this. Then replace the exported function's docstring paragraph:

```ts
 * Concept contributors are read from attribute mappings. SQL names are read
 * from an explicit select list. `SELECT *`, unreadable SQL, and a dataset
 * with no attributed names fail wide to `"all"`.
```

with:

```ts
 * Concept contributors are read from attribute mappings. SQL names are read
 * from an explicit select list. `SELECT *`, unreadable SQL, a `NATURAL` join,
 * and a dataset with no attributed names fail wide to `"all"`.
```

- [ ] **Step 4: Run the tests to see them pass.**

Run: `pnpm vitest run getNeededColumnsFromQuery`
Expected: PASS, `Tests  18 passed (18)`.

- [ ] **Step 5: Verify.** Run the three per-task commands, then `pnpm test:frontend` and `pnpm lint`. Expected: all pass.

- [ ] **Step 6: Commit.**

```bash
git add src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.ts src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.test.ts
git commit -m "fix(qetl): load every column for a query with a NATURAL join"
```

---

### Task 3: Fail wide on ambiguous names in multi-dataset statements (tests 1-4 and 7-10, rules R2 to R5)

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.test.ts`
- Modify: `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.ts`

- [ ] **Step 1: Write the failing tests.** In the test file, directly below `const B_DATASET_ID = ...`, add:

```ts
const C_DATASET_ID = "dddddddd-4444-4444-8444-dddddddddddd" as Dataset.Id;
```

Then, inside `describe("multi-dataset statements", ...)`, after its last test (`keeps narrow sets when a concept view's columns are qualified by its table name`), add:

```ts
    it("widens both datasets when a bare column sits beside dataset-qualified ones", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", ${B_TABLE}."zone", "status" ` +
            `FROM ${A_TABLE} JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when both are read through AS aliases", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT a."id", b."zone", ${A_TABLE}."name" FROM ${A_TABLE} AS a ` +
            `JOIN ${B_TABLE} AS b ON a."id" = b."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when only one is read through an alias", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id", b."zone" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} AS b ON ${A_TABLE}."id" = b."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when they join on a USING column", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."x", ${B_TABLE}."y" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} USING ("id")`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when a subquery reads a bare column", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT ${A_TABLE}."id" FROM ${A_TABLE} WHERE ${A_TABLE}."id" IN ` +
            `(SELECT "aid" FROM ${B_TABLE} WHERE ${B_TABLE}."zone" = 'x')`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when one is read through a CTE", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `WITH b_rows AS (SELECT "aid", ${B_TABLE}."zone" FROM ${B_TABLE}) ` +
            `SELECT ${A_TABLE}."id", b_rows."zone" FROM ${A_TABLE} ` +
            `JOIN b_rows ON ${A_TABLE}."id" = b_rows."aid"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("widens both datasets when a table alias is written without AS", () => {
      expect(
        _getTwoDatasetNeededColumns(
          `SELECT a."id", ${A_TABLE}."name", ${B_TABLE}."zone" ` +
            `FROM ${A_TABLE} a JOIN ${B_TABLE} b ON a."id" = b."id"`,
        ),
      ).toEqual(BOTH_DATASETS_ALL);
    });

    it("keeps a dataset the SQL does not name at its concept-plan columns", () => {
      const conceptPlanOverC: ConceptRelationPlan = {
        ...CONCEPT_PLAN,
        contributingDatasetIds: [C_DATASET_ID],
        attributeColumns: [{ ...AGE_COLUMN, datasetId: C_DATASET_ID }],
      };

      expect(
        getNeededColumnsFromQuery({
          rawSql:
            `SELECT ${A_TABLE}."id", "status" FROM ${A_TABLE} ` +
            `JOIN ${B_TABLE} ON ${A_TABLE}."id" = ${B_TABLE}."id"`,
          datasetIds: [DATASET_ID, B_DATASET_ID, C_DATASET_ID],
          conceptRelations: [conceptPlanOverC],
        }),
      ).toEqual({
        ...BOTH_DATASETS_ALL,
        [C_DATASET_ID]: ["age_years", "person_id"],
      });
    });
```

- [ ] **Step 2: Run them to see them fail.**

Run: `pnpm vitest run getNeededColumnsFromQuery`
Expected: FAIL, `Tests  8 failed | 18 passed (26)`, each an `AssertionError: expected { ... } to deeply equal { ... }`. What each receives today:

| Test | Receives today |
| --- | --- |
| bare column (P1) | A `["id"]`, B `["id","zone"]` |
| both AS aliases (P2) | A `["name"]`, B `"all"` |
| one alias (P3) | A `["id"]`, B `"all"` |
| USING (P4) | A `["x"]`, B `["y"]` |
| subquery (P6) | A `["id"]`, B `["zone"]` |
| CTE | A `["id"]`, B `["zone"]` |
| alias without AS | A `["name"]`, B `["zone"]` |
| third dataset C | A `["id"]`, B `["id"]`, C `["age_years","person_id"]` |

- [ ] **Step 3: Extend the imports.** In `getNeededColumnsFromQuery.ts`, replace lines 7-13:

```ts
import { getIdentifierParts } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlIdentifiers";
import {
  getKeywordIndex,
  getParenthesisDepths,
  getSqlTokens,
  isKeywordToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
```

with:

```ts
import {
  getIdentifierParts,
  getRelationRefFromTableName,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlIdentifiers";
import {
  getKeywordIndex,
  getParenthesisDepths,
  getSqlTokens,
  isKeywordToken,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
```

- [ ] **Step 4: Add the two types.** Directly below `type ColumnSetByDatasetId = Record<string, ColumnSet>;`, add:

```ts

/**
 * Where a bare name may refer to a select-list alias rather than a column.
 * `_collectMultiDatasetColumns` reads it once per statement and passes it to
 * `_getChainAttribution`, which uses it to tell an `ORDER BY` alias from a
 * column.
 */
type AliasScope = {
  aliasNames: ReadonlySet<string>;
  aliasScopeIndex: number | undefined;
  orderByIndex: number | undefined;
};

/**
 * What one identifier chain contributes to a statement that names two or
 * more datasets, read by `_getChainAttribution` and folded together by
 * `_collectMultiDatasetColumns`: a column pinned to one dataset, `"none"` for
 * a table name, a concept view's column, or an `ORDER BY` alias, and
 * `"ambiguous"` for a name that could belong to any dataset.
 */
type ChainAttribution =
  | { columnName: string; datasetId: string }
  | "ambiguous"
  | "none";
```

- [ ] **Step 5: Rename the single-dataset collector.** Change `function _collectSqlColumns(` to `function _collectSingleDatasetColumns(`. Its body stays as it is. Its one call site is replaced in Step 6.

- [ ] **Step 6: Add the multi-dataset collector and route to it.** Replace the whole `_getSqlColumnsByDatasetId` function (as Task 2 left it) with:

```ts
/**
 * True when the token at `index` continues a dotted chain, such as the `"id"`
 * in `"A"."id"`, rather than starting one. This is the same test
 * `getIdentifierParts` uses to extend a chain: a `.` after an identifier.
 */
function _isChainContinuation(options: Readonly<TokenAtIndex>): boolean {
  const { tokens, index } = options;
  return (
    isSymbolToken({ token: tokens[index - 1], value: "." }) &&
    tokens[index - 2]?.kind === "identifier"
  );
}

/** True when `name` is a concept view's table name, `concept_<id>`. */
function _isConceptTableName(name: string): boolean {
  return getRelationRefFromTableName(name)?.kind === "concept";
}

/** What the identifier chain that starts at `index` contributes. */
function _getChainAttribution(
  options: Readonly<
    TokenAtIndex & { aliasScope: AliasScope; sqlDatasetIds: readonly string[] }
  >,
): ChainAttribution {
  const { aliasScope, index, sqlDatasetIds, tokens } = options;
  const parts = getIdentifierParts({ startIndex: index, tokens })?.parts ?? [];
  const [headName] = parts;
  const columnName = parts.at(-1);
  if (headName === undefined || columnName === undefined) {
    return "none";
  }
  const isQualified = parts.length >= 2;
  // A relation's own table name is the table, not a column, and a concept
  // view's columns come from its concept plan rather than from the SQL.
  if (
    _isConceptTableName(headName) ||
    (!isQualified && sqlDatasetIds.includes(headName))
  ) {
    return "none";
  }
  if (isQualified) {
    // Only a dataset id pins a qualified name to one dataset. A table alias,
    // a CTE or subquery name, or a struct column could stand for any of them.
    return sqlDatasetIds.includes(headName)
      ? { columnName, datasetId: headName }
      : "ambiguous";
  }
  // A bare name could be a column of any dataset. The one exception is a
  // select-list alias read from `ORDER BY` on, which names no column at all.
  const aliasColumns = aliasScope.aliasNames.has(headName)
    ? _getAliasReferenceColumns({ ...aliasScope, columnName: headName, index })
    : [headName];
  return aliasColumns === "all" || aliasColumns.length > 0
    ? "ambiguous"
    : "none";
}

/**
 * The columns a statement naming two or more datasets reads from each, or
 * `"ambiguous"` when any name in it cannot be pinned to exactly one dataset.
 */
function _collectMultiDatasetColumns(
  tokens: readonly SqlToken[],
  sqlDatasetIds: readonly string[],
): ColumnSetByDatasetId | "ambiguous" {
  const aliasScope = {
    aliasNames: _getAliasNames(tokens),
    aliasScopeIndex: _getAliasScopeIndex(tokens),
    orderByIndex: _getTopLevelKeywordIndex({ tokens, keyword: "ORDER" }),
  };
  // Only a chain's head is read. The `"id"` in `"A"."id"` belongs to the
  // chain `"A"` starts, and reading it again as a bare name would make every
  // fully qualified statement look ambiguous.
  const attributions = tokens.flatMap((_token, index) => {
    return _isChainContinuation({ tokens, index }) ||
      _shouldSkipIdentifier(tokens, index)
      ? []
      : [_getChainAttribution({ aliasScope, index, sqlDatasetIds, tokens })];
  });
  if (attributions.includes("ambiguous")) {
    return "ambiguous";
  }
  return attributions.reduce<ColumnSetByDatasetId>(
    (columnsByDatasetId, attribution) => {
      if (typeof attribution === "string") {
        return columnsByDatasetId;
      }
      const prior = columnsByDatasetId[attribution.datasetId] ?? [];
      columnsByDatasetId[attribution.datasetId] = unionColumnSets(prior, [
        attribution.columnName,
      ]);
      return columnsByDatasetId;
    },
    {},
  );
}

/** Every dataset the statement names, each needing all of its columns. */
function _buildAllColumnsByDatasetId(
  sqlDatasetIds: readonly string[],
): ColumnSetByDatasetId {
  return Object.fromEntries(
    sqlDatasetIds.map((datasetId) => {
      return [datasetId, "all"];
    }),
  );
}

function _getSqlColumnsByDatasetId(
  rawSql: string,
): ColumnSetByDatasetId | "all" {
  const sqlDatasetIds = _getSqlDatasetIds(rawSql);
  if (sqlDatasetIds === undefined) {
    return "all";
  }
  const tokens = getSqlTokens(rawSql);
  // A `NATURAL` join matches on every column its two sides share, and the
  // SQL names none of them, so like `*` it reads columns no name reveals.
  if (
    _selectListHasStar(tokens) ||
    tokens.some((token) => {
      return isKeywordToken({ token, keywords: "NATURAL" });
    })
  ) {
    return _buildAllColumnsByDatasetId(sqlDatasetIds);
  }
  if (sqlDatasetIds.length < 2) {
    return _collectSingleDatasetColumns(tokens, sqlDatasetIds);
  }
  const multiDatasetColumns = _collectMultiDatasetColumns(
    tokens,
    sqlDatasetIds,
  );
  return multiDatasetColumns === "ambiguous"
    ? _buildAllColumnsByDatasetId(sqlDatasetIds)
    : multiDatasetColumns;
}
```

Notes for the implementer: `{ ...aliasScope, columnName: headName, index }` passes `aliasNames` through a spread, which TypeScript does not treat as an excess property. Each new function is under 40 lines. Do not add the `R3a`-style rule labels to comments: they name the spec, not the code.

- [ ] **Step 7: Extend the docstring.** Replace the exported function's paragraph from Task 2:

```ts
 * Concept contributors are read from attribute mappings. SQL names are read
 * from an explicit select list. `SELECT *`, unreadable SQL, a `NATURAL` join,
 * and a dataset with no attributed names fail wide to `"all"`.
```

with:

```ts
 * Concept contributors are read from attribute mappings. SQL names are read
 * from an explicit select list. `SELECT *`, unreadable SQL, a `NATURAL` join,
 * and a dataset with no attributed names fail wide to `"all"`. So does every
 * dataset in a statement that names two or more datasets and uses any name
 * not qualified by a dataset id, such as a bare column or a table alias.
```

- [ ] **Step 8: Run the tests to see them pass.**

Run: `pnpm vitest run getNeededColumnsFromQuery`
Expected: PASS, `Tests  26 passed (26)`.

- [ ] **Step 9: Prove pin 11 can fail.** In `_collectMultiDatasetColumns`, temporarily replace `_isChainContinuation({ tokens, index }) ||` with `false ||` (do not just delete it: a bare `return` before the line break returns `undefined`). Rerun the focused command. Expected: `Tests  4 failed | 22 passed (26)`, the four `keeps narrow sets ...` tests in `multi-dataset statements`, each receiving both datasets as `"all"`. Restore the call and rerun: `Tests  26 passed (26)`.

- [ ] **Step 10: Verify.** Run the three per-task commands, then `pnpm test:frontend`, `pnpm lint`, and `pnpm test:executed perPeriodConceptQuery`. Expected: all pass. A failure in another suite that asserted a narrow set for multi-dataset SQL is a real behavior change: report it rather than editing that test.

- [ ] **Step 11: Commit.**

```bash
git add src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.ts src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.test.ts
git commit -m "fix(qetl): fail wide on ambiguous names in multi-dataset SQL"
```

---

### Task 4: Record the shipped behavior in `docs/qetl-architecture.md`

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `docs/qetl-architecture.md:366-374,715`

- [ ] **Step 1: Rewrite section 6's "Known deviation" paragraph.** Replace:

```markdown
**Known deviation.** The relation-cache design required raw SQL to need
`"all"` columns, because the analyzer cannot tell which relation a bare column
belongs to; projection could then only fail wide. The built
`getNeededColumnsFromQuery` instead guesses columns from SQL tokens, and the
confirmed failures in section 13 (an alias without `AS`, a typed literal, a
multi-dataset statement) come from that guessing. Restoring the fail-wide
guarantee, by returning `"all"` whenever attribution is ambiguous, is roadmap
item P0.9 in
Avandar's Linear roadmap.
```

with:

```markdown
**Known deviation.** The relation-cache design required raw SQL to need
`"all"` columns, because the analyzer cannot tell which relation a bare column
belongs to; projection could then only fail wide. The built
`getNeededColumnsFromQuery` instead reads columns from SQL tokens, and fails
wide wherever that reading could pin a name to the wrong dataset. A statement
that names two or more datasets needs `"all"` from each of them as soon as it
uses a name not qualified by a dataset id. Only a concept view's qualified
columns and an `ORDER BY` reference to a select-list alias are exempt. A
statement with a `NATURAL` join needs `"all"` from every dataset it names. The
guesses that remain are single-dataset ones, listed in section 13.
```

- [ ] **Step 2: Replace section 13's multi-dataset row.** Replace:

```markdown
| In a multi-dataset statement that qualifies some names, unqualified names are not attributed, so the projection can drop a needed column | verified | `getNeededColumnsFromQuery.ts` |
```

with:

```markdown
| A statement that names two or more datasets and uses any name not qualified by a dataset id (a bare column, a table alias, a CTE name, a window frame keyword, a typed literal), or any statement with a `NATURAL` join, loads every column of every dataset it names. Correct, but wider than needed | verified | `getNeededColumnsFromQuery.ts` |
```

Leave the heading date and the alias-without-`AS` row alone: they belong to Task 5.

- [ ] **Step 3: Check.**

Run: `git diff --check && ! git diff -U0 docs/qetl-architecture.md | grep -n $'\xe2\x80\x94'`
Expected: no output, exit 0.

- [ ] **Step 4: Commit.** This also commits the approved spec and this plan.

```bash
git add docs/qetl-architecture.md docs/superpowers/specs/2026-11-30-ava-366-column-projection-safety-design.md docs/superpowers/plans/2026-12-02-ava-366-column-projection-safety.md
git commit -m "docs(qetl): record that multi-dataset column inference fails wide"
```

---

### Task 5: Rewrite section 13's alias-without-`AS` row (conditional on Pablo's answer to A5)

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

**Run only if Pablo answers yes to A5.** If the answer is no, skip this task: nothing else depends on it.

**Files:**
- Modify: `docs/qetl-architecture.md:701,714`

- [ ] **Step 1: Bump the section date.** Replace:

```markdown
## 13. Known limitations and open gaps (as of 2026-10-09)
```

with:

```markdown
## 13. Known limitations and open gaps (as of 2026-11-30)
```

No document links to this heading's anchor.

- [ ] **Step 2: Rewrite the row.** `projectParquetBlob` (`src/clients/DuckDbClient/projectParquetBlob/projectParquetBlob.ts`, lines 24-61) keeps only requested names that are real columns of the file, matched without regard to case, and loads the whole file when none match. Replace:

```markdown
| Column inference attributes a table alias written without `AS` and a typed literal's keyword (`TIMESTAMP`, `DATE`, `INTERVAL`) as columns. When the dataset has a column the query does not name and no `"all"` copy is cached, the projection fails with a binder error, unless the keyword happens to equal a column name (`DATE` over a `date` column succeeds with a duplicate `date_1`) | verified | `getNeededColumnsFromQuery.ts`, `getParquetColumnNamesFromNeeded.ts` |
```

with:

```markdown
| In a single-dataset statement, column inference collects a table alias written without `AS` and a typed literal's keyword (`TIMESTAMP`, `DATE`, `INTERVAL`) as column names. The load keeps only requested names that are real columns of the Parquet file, matched without regard to case, so such a name no longer fails the query. When it equals a real column's name (`DATE` over a `date` column), that column is loaded too: wider than needed, but correct | by reading | `getNeededColumnsFromQuery.ts`, `projectParquetBlob.ts` |
```

- [ ] **Step 3: Check.**

Run: `git diff --check && ! git diff -U0 docs/qetl-architecture.md | grep -n $'\xe2\x80\x94'`
Expected: no output, exit 0.

- [ ] **Step 4: Commit.**

```bash
git add docs/qetl-architecture.md
git commit -m "docs(qetl): correct the alias-without-AS column inference gap"
```

---

## Final review

help-me-pick: bug-hunting-and-code-review L2 (hours=0.75 cause=known material=familiar stakes=none verified=no)

Run after Task 4, or after Task 5 when it runs. First run `pnpm test:frontend`, `pnpm type-check`, `pnpm lint`, and `pnpm test:executed perPeriodConceptQuery`; all must pass. Then review `git diff 0a4aa8a86...HEAD` against the spec, checking that:

- The single-dataset path is untouched apart from the rename: `_getColumnRefAtIndex`, `_getAliasReferenceColumns` and the collector body show no diff.
- The heads-only walk cannot skip a token `getIdentifierParts` would read as a head, and cannot read a continuation as a head.
- R3b and R3d exempt only exact relation table names, and R3e exempts only an alias reference after the top-level `ORDER BY`.
- Every new function is 45 lines or fewer, carries no spec rule labels in comments, and the docs match the tests.

## Spec coverage

| Spec item | Where |
| --- | --- |
| R0 star and unreadable SQL | unchanged; existing tests |
| R1 `NATURAL` | Task 2, tests 5 and 6 |
| R2 single dataset | Task 3 Step 6 (`length < 2`), tests 15 to 17 |
| R3a to R3e, R4 | Task 3, tests 1 to 4, 7 to 9, 11 to 14 |
| R5 dataset not in S | Task 3, test 10 |
| Docstring | Task 2 Step 3, Task 3 Step 7 |
| Section 6, section 13 multi-dataset row | Task 4 |
| Section 13 alias row and date (Q4) | Task 5, conditional on A5 |

| Spec test | Test name |
| --- | --- |
| 1 | widens both datasets when a bare column sits beside dataset-qualified ones |
| 2 | widens both datasets when both are read through AS aliases |
| 3 | widens both datasets when only one is read through an alias |
| 4 | widens both datasets when they join on a USING column |
| 5 | widens both datasets joined by NATURAL JOIN |
| 6 | widens a dataset NATURAL JOINed to a concept view |
| 7 | widens both datasets when a subquery reads a bare column |
| 8 | widens both datasets when one is read through a CTE |
| 9 | widens both datasets when a table alias is written without AS |
| 10 | keeps a dataset the SQL does not name at its concept-plan columns |
| 11 | keeps narrow sets when every name is dataset-qualified |
| 12 | keeps narrow sets for a fully qualified correlated subquery |
| 13 | keeps narrow sets when ORDER BY names a select-list alias |
| 14 | keeps narrow sets when a concept view's columns are qualified by its table name |
| 15 | reads columns qualified by a single dataset's AS alias |
| 16 | keeps a single-dataset self-join narrow |
| 17 | the 10 existing tests, unedited |
