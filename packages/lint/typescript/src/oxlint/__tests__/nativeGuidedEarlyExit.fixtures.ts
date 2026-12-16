import type { GuidedFixture } from "./nativeGuidedRules.fixtures";

const COLLECTION_LOOP_CODE: string = "avandar(collection-loops)";
const EARLY_EXIT_CODE: string = "avandar(early-exit-loops)";

/** Builds a module whose helper is a `some`-shaped loop under `directive`. */
function _buildSomeLoopSource(directive: string | undefined): string {
  return [
    "function _hasMatch(items: number[]): boolean {",
    ...(directive ? [`  // ${directive}`] : []),
    "  for (const item of items) {",
    "    if (item > 1) {",
    "      return true;",
    "    }",
    "  }",
    "  return false;",
    "}",
    "",
    "console.log(_hasMatch([1]));",
    "",
  ].join("\n");
}

const PAIR_SEARCH_SOURCE: string = [
  "function _findPair(items: number[]): [number, number] | undefined {",
  "  for (let left = 0; left < items.length; left += 1) {",
  "    for (let right = left + 1; right < items.length; right += 1) {",
  "      if (items[left]! === items[right]!) {",
  "        return [left, right];",
  "      }",
  "    }",
  "  }",
  "  return undefined;",
  "}",
  "",
  "console.log(_findPair([1]));",
  "",
].join("\n");

/**
 * Builds fixtures for `avandar/early-exit-loops`: a `some`-shaped loop both
 * loop rules report, the same loop under a reasoned `collection-loops`
 * disable that still gets the early-exit report, and a nested pair search,
 * whose inner `left + 1` walk `avandar/require-imperative-reason` reports.
 */
export function createEarlyExitLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/earlyExitLoops/someLoop.ts",
      source: _buildSomeLoopSource(undefined),
      codes: [COLLECTION_LOOP_CODE, EARLY_EXIT_CODE],
    },
    {
      path: "src/earlyExitLoops/collectionLoopDisabled.ts",
      source: _buildSomeLoopSource(
        "oxlint-disable-next-line avandar/collection-loops -- Early exit",
      ),
      codes: [EARLY_EXIT_CODE],
    },
    {
      path: "src/earlyExitLoops/pairSearch.ts",
      source: PAIR_SEARCH_SOURCE,
      codes: [
        COLLECTION_LOOP_CODE,
        EARLY_EXIT_CODE,
        "avandar(require-imperative-reason)",
      ],
    },
  ];
}
