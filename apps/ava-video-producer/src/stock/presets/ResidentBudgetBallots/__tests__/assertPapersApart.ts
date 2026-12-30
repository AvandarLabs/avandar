import assert from "node:assert/strict";
import { getSharedBox } from "./ballotPaint";
import type { DrawnPaper } from "./ballotStage";

/** Asserts that no two papers paint on the same spot, outlines included. */
export function assertPapersApart({
  papers,
  label,
}: Readonly<{ papers: readonly DrawnPaper[]; label: string }>): void {
  papers.forEach(({ key, ink }, index) => {
    papers.slice(index + 1).forEach((other) => {
      const shared = ink && other.ink && getSharedBox(ink, other.ink);
      assert.ok(
        !shared,
        `${label}: ${other.key} is on ${key}, ${JSON.stringify(shared)}`,
      );
    });
  });
}
