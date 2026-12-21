# QETL: Column Inference Fails Wide in Multi-Dataset SQL

**Author:** Juan Pablo Sarmiento (pablo@avandarlabs.com)
**Date:** 2026-11-30
**Status:** Approved 2026-12-02
**Linear:** AVA-366 "Restore column-projection safety guarantee for raw SQL"
**Scope:** `src/clients/qetl/QueryMediator/getNeededColumnsFromQuery/` (module
and test) and `docs/qetl-architecture.md` (sections 6 and 13)

## Context

The relation cache loads a dataset with only the columns a query needs. Its
design requires that inference fail wide: when in doubt, ask for `"all"`. A
needed set that is too wide costs bytes. One that is too narrow costs the
query: DuckDB raises `Binder Error: Referenced column ... not found`, or, for a
`NATURAL JOIN`, silently joins on fewer columns.

`getNeededColumnsFromQuery` fails narrow in multi-dataset statements. Each
dataset that receives at least one attributed name gets a finite list, and any
name the module could not attribute is simply dropped.

## Problem

Root cause, in `_getColumnRefAtIndex` (`getNeededColumnsFromQuery.ts`, lines
227-263):

- A qualified name is attributed only when its qualifier is a dataset id
  (lines 247-251). A table alias, CTE name, or subquery alias returns
  `undefined`.
- An unqualified name is attributed only when the statement names exactly one
  dataset (lines 252-257). With two or more it returns `undefined`.
- `_collectSqlColumns` (lines 292-329) treats `undefined` as "contributes
  nothing", and `_getCombinedColumnSet` (lines 349-365) falls back to `"all"`
  only for a dataset with zero attributed names.

Reproduction: `A` and `B` stand for two dataset UUIDs,
`datasetIds: [A, B]`, `conceptRelations: []`. Outputs below were produced on
this branch today.

| # | SQL | Output today | Lost |
| --- | --- | --- | --- |
| P1 | `SELECT "A"."id", "B"."zone", "status" FROM "A" JOIN "B" ON "A"."id" = "B"."id"` | A `["id"]`, B `["id","zone"]` | `status` |
| P2 | `SELECT a."id", b."zone", "A"."name" FROM "A" AS a JOIN "B" AS b ON a."id" = b."id"` | A `["name"]`, B `"all"` | A's `id` |
| P3 | `SELECT "A"."id", b."zone" FROM "A" JOIN "B" AS b ON "A"."id" = b."id"` | A `["id"]`, B `"all"` | nothing, by accident |
| P4 | `SELECT "A"."x", "B"."y" FROM "A" JOIN "B" USING ("id")` | A `["x"]`, B `["y"]` | `id` from both |
| P5 | `SELECT "A"."x", "B"."y" FROM "A" NATURAL JOIN "B"` | A `["x"]`, B `["y"]` | every shared column |
| P6 | `SELECT "A"."id" FROM "A" WHERE "A"."id" IN (SELECT "aid" FROM "B" WHERE "B"."zone" = 'x')` | A `["id"]`, B `["zone"]` | B's `aid` |
| P7 | `SELECT "x" FROM "A" NATURAL JOIN "concept_<uuid>"` with `datasetIds: [A]` | A `["concept_<uuid>","x"]` | every column A shares with the concept view |

P5 and P7 were checked in real DuckDB (`@duckdb/node-api` 1.5.5): when the
projection drops every shared column the query fails with
`No columns found to join on in NATURAL JOIN`, and when it keeps some but not
all of them the join runs on fewer keys and returns extra rows with no error.

## What already landed, and what remains

- **Landed (on develop): `bb3a66132`** "fix(qetl): project only real columns
  when loading a dataset for a query". `projectParquetBlob`
  (`src/clients/DuckDbClient/projectParquetBlob/projectParquetBlob.ts`, lines
  24-61) now keeps only requested names that are real columns of the file,
  matched case-insensitively, and returns the blob unprojected when none
  match. This fixes **over-attribution**: a CTE name, an alias written without
  `AS`, or a keyword such as `DATE` no longer fails the query.
- **Remains: under-attribution.** A name that inference drops never reaches
  `projectParquetBlob`, so its filter cannot help. Every case in the table
  above is still live.

## Goals

- In a statement that names two or more datasets, every name the module cannot
  pin to exactly one dataset widens every dataset the statement names to
  `"all"`.
- Any `NATURAL` join widens every dataset the statement names, whatever their
  count.
- Fully dataset-qualified multi-dataset queries keep their narrow sets.
- Single-dataset behavior is unchanged.

## Non-goals

- Resolving a table alias or CTE name to its dataset (see Alternatives).
- Scope-aware attribution of subquery or CTE bodies.
- Gaps that live entirely inside a single-dataset statement (struct field
  access, `COLUMNS(...)`). Listed under open questions.
- Any change outside this module, its test, and the two doc passages.

## Proposed behavior

Definitions:

- **SQL datasets (S):** the distinct dataset ids the analyzer reports for the
  statement (`_getSqlDatasetIds`). A self-join counts once.
- **Identifier chain:** a dotted identifier read by `getIdentifierParts`. Its
  **head** is its first token. A token directly after a `.` is a continuation,
  not a head.
- **Qualifier:** the first part of a chain with two or more parts.

Rules, applied in order:

| Rule | Input | Output |
| --- | --- | --- |
| R0 | Unreadable SQL, or `*` in the top-level select list | Unchanged: `"all"` |
| R1 | Any unquoted `NATURAL` keyword token, at any depth | Every dataset in S is `"all"` |
| R2 | \|S\| = 1 | Unchanged. Every chain's last part is attributed to the one dataset, as today |
| R3 | \|S\| >= 2. Walk chain heads only, skipping the identifiers `_shouldSkipIdentifier` already skips | See R3a to R3e |
| R3a | Qualifier is a dataset id in S | Attribute the last part to that dataset (today's behavior) |
| R3b | Qualifier is a non-dataset relation table name (`getRelationRefFromTableName` returns a `concept` ref) | Contributes nothing. Concept contributors' columns come from the concept plan |
| R3c | Any other qualifier: table alias, CTE or subquery alias, struct column | **Ambiguous** |
| R3d | Unqualified name that is a relation table name (a dataset id in S, or `concept_<uuid>`) | Contributes nothing: it is the table, not a column |
| R3e | Any other unqualified name | Run today's alias logic (`_getAliasReferenceColumns`). If it contributes `[]` (an alias in `ORDER BY`), nothing. Otherwise **ambiguous** |
| R4 | Statement is ambiguous | Every dataset in S is `"all"` |
| R5 | A dataset in `datasetIds` but not in S | Unchanged: its concept-plan columns, or `"all"` when it has none |

Concept-plan columns are still unioned in afterwards, and `"all"` absorbs
them. Caller overrides (`neededColumnsByDatasetId`) still replace inference in
`queryRunner.ts`.

The "heads only" detail is load-bearing. Today the reducer visits every token,
so the `"id"` in `"A"."id"` is also seen as a bare `"id"`. That is harmless now
because a bare name in a multi-dataset statement is dropped. Under R3e it would
mark every fully qualified query ambiguous. The single-dataset path keeps
visiting every token, because that is how `t."id"` reaches the one dataset
today (R2).

How each case resolves:

| # | Trigger | New output |
| --- | --- | --- |
| P1 | R3e on `"status"` | A `"all"`, B `"all"` |
| P2 | R3c on `a."id"` | A `"all"`, B `"all"` |
| P3 | R3c on `b."zone"` | A `"all"`, B `"all"` (now by rule) |
| P4 | R3e on `"id"` inside `USING (...)` | A `"all"`, B `"all"` |
| P5 | R1 | A `"all"`, B `"all"` |
| P6 | R3e on `"aid"` | A `"all"`, B `"all"` |
| P7 | R1 | A `"all"` |
| Alias without `AS` (`FROM "A" a JOIN "B" b`) | R3e on `a`, R3c on `a."id"` | both `"all"` |
| Correlated, fully qualified | none | unchanged, narrow |
| `ORDER BY total` where `total` is a select alias | R3e contributes `[]` | unchanged, narrow |

Implementation shape: split `_collectSqlColumns` into the existing
single-dataset collector and a multi-dataset collector that returns either a
`ColumnSetByDatasetId` or an `"ambiguous"` marker. `_getSqlColumnsByDatasetId`
checks R1 next to the existing star check and maps an ambiguous result to
`"all"` per dataset in S, exactly as the star branch does. The public
signature and the exported docstring stay, with the docstring extended to name
the new fail-wide cases. Each function stays under 45 lines.

## Alternatives considered

| Option | Benefit | Cost | Verdict |
| --- | --- | --- | --- |
| **A. Fail wide on ambiguity (this spec)** | Never under-projects a multi-dataset statement. Small, local, easy to test | Every multi-dataset query that uses an alias, a bare column, a CTE, a window frame keyword (`PARTITION`, `ROWS`), or a typed literal (`DATE '...'`) loads every column of every dataset it names | **Recommended** |
| B. Ticket item 1: `"all"` when any inferred name is not a declared column | Would also catch single-dataset struct access (`"s"."f"` infers `f`) | Under-projection comes only from *dropped* names. An attributed name can only widen a set, and a wrong-but-real attribution only over-projects. So B adds no multi-dataset safety, widens every CTE, alias-without-`AS`, and concept join, and needs dataset columns this module does not have (they are read in `queryRunner.ts`) | Reject |
| C. Ticket item 2 as written: `"all"` on any unqualified or alias-qualified name | Same safety as A | Without R3b, R3d and the `ORDER BY` alias case, every multi-dataset query widens on its own `FROM "A"` table token, concept joins, and `ORDER BY total` | A is C with those exact exemptions |
| D. Resolve aliases to datasets (`FROM "A" AS a` makes `a."x"` belong to A) | Narrow fetches for alias-heavy chat SQL | Needs scope: aliases are reused across subqueries and CTEs, can be written without `AS`, and can shadow. A wrong binding is an under-projection, the failure this ticket removes. Bare names still need A anyway | Defer. If ever built, layer it on top of A for top-level, non-shadowed aliases only |

Why the cost of A is acceptable: the cache grows monotonically. The first
multi-dataset query stores each relation as `"all"`, and every later query on
those relations, narrow or wide, is a hit until the entry goes stale or is
evicted. App-built multi-dataset SQL (map boundary joins, data-agent query
plans) reads datasets through CTEs with unqualified names, so by reading it
already lands on `"all"` today and does not change.

## Test plan

Red/green TDD in `getNeededColumnsFromQuery.test.ts`. Add a second dataset id
constant (`B_DATASET_ID`) and a `describe("multi-dataset statements")` block.

Red today, green after the change:

1. P1: a bare column next to dataset-qualified ones widens both datasets.
2. P2: alias-qualified names on both sides widen both datasets.
3. P3: one alias-qualified name widens both datasets, including the one whose
   only names were dataset-qualified.
4. P4: a `USING` column widens both datasets.
5. P5: `NATURAL JOIN` between two datasets widens both.
6. P7: `NATURAL JOIN` between one dataset and a concept view widens the
   dataset.
7. P6: a bare name inside an `IN (SELECT ...)` subquery widens both,
   including B, whose only other name was dataset-qualified.
8. A CTE over B joined to A by its CTE name widens both.
9. An alias written without `AS` (`FROM "A" a JOIN "B" b`) widens both.
10. A multi-dataset ambiguous statement plus a concept plan for a third
    dataset C not named in the SQL: A and B are `"all"`, C keeps exactly its
    plan columns.

Green today, pinned against regression:

11. Fully dataset-qualified join: A `["id"]`, B `["id","zone"]`. This is the
    test that fails if the trailing part of a chain is read as a bare name.
12. Fully qualified correlated subquery: A `["id"]`, B `["aid"]`.
13. Fully qualified grouped join ending `ORDER BY total` on a select alias
    stays narrow.
14. Concept-qualified names in a two-dataset statement
    (`JOIN "concept_<uuid>" ON "concept_<uuid>"."external_id" = "A"."id"`)
    do not widen.
15. Single dataset with `AS` alias: `SELECT t."id", t."name" FROM "A" AS t`
    gives `["id","name"]`.
16. Single-dataset self-join with two aliases stays narrow
    (`["id","name","pid"]`).
17. The existing single-dataset tests stay unchanged.

Run with `pnpm vitest run getNeededColumnsFromQuery`. No executed DuckDB test
is needed: the module is pure, and `projectParquetBlob` behavior is unchanged.

## Doc updates

`docs/qetl-architecture.md`:

- **Section 13**, row "In a multi-dataset statement that qualifies some names,
  unqualified names are not attributed, so the projection can drop a needed
  column" becomes a cost row: "A statement that names two or more datasets
  and uses any name not qualified by a dataset id (a bare column, a table
  alias, a CTE name, a window frame keyword, a typed literal), or any
  statement with a `NATURAL` join, loads every column of every dataset it
  names. Correct, but wider than needed" | verified | `getNeededColumnsFromQuery.ts`.
- **Section 6**, "Known deviation" paragraph: state that multi-dataset
  statements now fail wide, and that the remaining guesses are single-dataset
  ones. Drop the pointer to the roadmap item once this lands.
- Section 13's heading date and its alias-without-`AS` row: see Q4.

## Open questions

| # | Question | Recommendation | Decision |
| --- | --- | --- | --- |
| Q1 | Adopt ticket item 1 (fail wide when an inferred name is not a declared column)? | No. It adds no safety for the multi-dataset bug, widens common single-dataset shapes, and needs catalog data this module does not read. Option B above | No (2026-12-02). Not planned |
| Q2 | Keep the concept exemptions (R3b, R3d), which narrow the ticket's item 2? | Yes. They are exact table-name checks, not alias guesses, and without them every concept join in a multi-dataset query widens for nothing | Keep (2026-12-02), together with the `ORDER BY` alias exemption in R3e |
| Q3 | Exempt structural keywords (`PARTITION BY`, `ROWS BETWEEN`, a typed literal followed by a string) from R3e now? | Defer. An unquoted column can be named `date` or `rows`, so each exemption needs its own structural proof and tests. Revisit if window or date-literal joins turn out common | Defer (2026-12-02). Not planned |
| Q4 | Section 13's alias-without-`AS` and typed-literal row looks stale after `bb3a66132` (the binder error it describes is now filtered out). Rewrite it in this change? | Yes, in the same doc edit, marked "by reading", and bump the section date to 2026-11-30 | Open |
| Q5 | File a follow-up for single-dataset under-projection: struct access (`SELECT "id", "s"."f"` infers `["f","id"]` and drops `s`) and `COLUMNS('regex')` next to a named column? | Yes, as a separate ticket. Both are single-dataset, outside this spec's scope, and struct columns are rare in today's sources | Open |

## Done when

- Tests 1 to 10 were seen failing before the change and pass after it, and
  tests 11 to 17 pass throughout.
- `pnpm vitest run getNeededColumnsFromQuery`, typecheck, and lint pass.
- The section 6 and section 13 doc edits match the shipped behavior.
