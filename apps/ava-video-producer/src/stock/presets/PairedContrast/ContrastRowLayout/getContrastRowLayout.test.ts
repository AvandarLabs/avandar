import assert from "node:assert/strict";
import test from "node:test";
import { getContrastRowLayout } from "./getContrastRowLayout";
import type { ContrastRowLineCounts } from "./getContrastRowLayout";

const SHORT: Readonly<ContrastRowLineCounts> = { label: 1, left: 1, right: 1 };
const WRAPPED: Readonly<ContrastRowLineCounts> = {
  label: 3,
  left: 3,
  right: 3,
};
const FOUR_LINE: Readonly<ContrastRowLineCounts> = {
  label: 1,
  left: 4,
  right: 4,
};

function _close({
  actual,
  expected,
  label,
}: Readonly<{ actual: number; expected: number; label: string }>): void {
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${label}: ${actual} !== ${expected}`,
  );
}

function _layout({
  rows,
  headingLines = 1,
  footerLines = 1,
  strokeWidth = 2,
}: Readonly<{
  rows: ContrastRowLineCounts[];
  headingLines?: number;
  footerLines?: number;
  strokeWidth?: number;
}>) {
  return getContrastRowLayout({
    rows,
    headingLines,
    footerLines,
    lineHeight: 1.3,
    strokeWidth,
  });
}

test("a single short row keeps the authored first baselines", () => {
  const layout = _layout({ rows: [SHORT] });
  const [row] = layout.rows;
  _close({ actual: row.valueBaseline, expected: 265, label: "value" });
  _close({ actual: row.labelBaseline, expected: 271, label: "label" });
  _close({ actual: row.textTop, expected: 247, label: "text top" });
  _close({ actual: row.bandTop, expected: 235, label: "band top" });
  _close({ actual: layout.clearance, expected: 12, label: "clearance" });
  _close({ actual: layout.footer.baseline, expected: 578, label: "footer" });
  assert.ok(layout.footer.top > 554, "footer clears the panel bottom");
});

test("two short rows keep the authored 100 unit pitch", () => {
  const layout = _layout({ rows: [SHORT, SHORT] });
  _close({ actual: layout.rows[1].valueBaseline, expected: 365, label: "v2" });
  _close({ actual: layout.rows[1].labelBaseline, expected: 371, label: "l2" });
});

test("three wrapped rows keep 12 units without touching neighbours", () => {
  const layout = _layout({
    rows: [WRAPPED, WRAPPED, WRAPPED],
    headingLines: 2,
  });
  _close({ actual: layout.clearance, expected: 12, label: "clearance" });
  layout.rows.forEach((row, index) => {
    _close({
      actual: row.textTop - row.bandTop,
      expected: 12,
      label: `row ${index} top clearance`,
    });
    _close({
      actual: row.bandBottom - row.textBottom,
      expected: 12,
      label: `row ${index} bottom clearance`,
    });
    const followingRow = layout.rows[index + 1];
    if (followingRow) {
      assert.ok(row.bandBottom < followingRow.textTop, `row ${index} gap`);
    }
  });
  const lastRow = layout.rows[layout.rows.length - 1];
  assert.ok(lastRow.bandBottom < layout.footer.top, "band clears footer");
});

test("a tall panel heading pushes the first row below its ink", () => {
  const layout = _layout({ rows: [SHORT], headingLines: 3 });
  _close({ actual: layout.rows[0].textTop, expected: 257.5, label: "top" });
  assert.ok(layout.rows[0].bandTop > 237, "band clears heading ink");
});

test("four-line rows grow the pitch and stay inside the panels", () => {
  const layout = _layout({ rows: [FOUR_LINE, FOUR_LINE, FOUR_LINE] });
  _close({ actual: layout.clearance, expected: 12, label: "clearance" });
  _close({ actual: layout.rows[0].textTop, expected: 213.5, label: "top" });
  const lastRow = layout.rows[layout.rows.length - 1];
  assert.ok(lastRow.bandBottom <= 550, "last band inside panel limit");
});

test("four-line rows under a two-line heading still keep 12 units", () => {
  const layout = _layout({
    rows: [FOUR_LINE, FOUR_LINE, FOUR_LINE],
    headingLines: 2,
  });
  _close({ actual: layout.clearance, expected: 12, label: "clearance" });
  _close({ actual: layout.rows[0].textTop, expected: 225.5, label: "top" });
  layout.rows.forEach((row, index) => {
    const followingRow = layout.rows[index + 1];
    if (followingRow) {
      assert.ok(row.bandBottom < followingRow.textTop, `row ${index} gap`);
    }
  });
  const lastRow = layout.rows[layout.rows.length - 1];
  _close({ actual: lastRow.bandBottom, expected: 550, label: "band limit" });
});

test("densest rows report the reduced clearance, never overlap", () => {
  const layout = _layout({
    rows: [FOUR_LINE, FOUR_LINE, FOUR_LINE],
    headingLines: 3,
  });
  _close({ actual: layout.clearance, expected: 5.5, label: "reduced" });
  layout.rows.forEach((row, index) => {
    const followingRow = layout.rows[index + 1];
    if (followingRow) {
      assert.ok(row.textBottom <= followingRow.textTop, `row ${index} order`);
      assert.ok(row.bandBottom < followingRow.textTop, `row ${index} gap`);
    }
  });
});

test("empty slots still reserve one line so the band has height", () => {
  const layout = _layout({ rows: [{ label: 0, left: 0, right: 0 }] });
  const [row] = layout.rows;
  _close({
    actual: row.textBottom - row.textTop,
    expected: 28.9,
    label: "reserved height",
  });
  assert.ok(row.bandBottom > row.bandTop, "band has height");
});

test("bracket boxes keep painted strokes clear of band and brackets", () => {
  const layouts = [
    _layout({ rows: [SHORT, SHORT] }),
    _layout({ rows: [FOUR_LINE, FOUR_LINE, FOUR_LINE], headingLines: 2 }),
    _layout({ rows: [FOUR_LINE, FOUR_LINE, FOUR_LINE], headingLines: 3 }),
    _layout({ rows: [FOUR_LINE, SHORT] }),
  ];
  layouts.forEach((layout) => {
    layout.rows.forEach((row, index) => {
      assert.ok(row.bracketTop <= row.textTop, "bracket above ink");
      assert.ok(row.bracketBottom >= row.textBottom, "bracket below ink");
      assert.ok(row.textTop - row.bracketTop <= 6, "bracket pad capped");
      const followingRow = layout.rows[index + 1];
      if (followingRow) {
        assert.ok(
          followingRow.bracketTop - row.bandBottom > 2,
          "band clear of following bracket paint",
        );
        assert.ok(
          followingRow.bandTop - row.bracketBottom > 2,
          "bracket clear of following band paint",
        );
        assert.ok(
          followingRow.bracketTop - row.bracketBottom > 2,
          "adjacent brackets keep painted strokes apart",
        );
      }
    });
  });
  const [shortRow] = _layout({ rows: [SHORT] }).rows;
  _close({
    actual: shortRow.textTop - shortRow.bracketTop,
    expected: 6,
    label: "authored bracket pad",
  });
});

test("a two-line footer raises its baseline so it stays on canvas", () => {
  const layout = _layout({ rows: [SHORT], footerLines: 2 });
  _close({ actual: layout.footer.baseline, expected: 572, label: "baseline" });
  _close({ actual: layout.footer.top, expected: 556, label: "footer top" });
  assert.ok(layout.footer.top > 554, "footer still clears the panel");
});

test("heavier strokes widen clearance so painted clearance holds", () => {
  [2, 4].forEach((strokeWidth) => {
    const layout = _layout({ rows: [SHORT, SHORT], strokeWidth });
    _close({
      actual: layout.clearance - strokeWidth / 2,
      expected: 11,
      label: `painted clearance basis at stroke ${strokeWidth}`,
    });
  });
  const heavy = _layout({ rows: [SHORT, SHORT], strokeWidth: 4 });
  _close({ actual: heavy.clearance, expected: 13, label: "heavy clearance" });
});

test("four-line rows keep bracket paint clear at line weight 1.25", () => {
  const layout = _layout({
    rows: [FOUR_LINE, FOUR_LINE, FOUR_LINE],
    headingLines: 2,
    strokeWidth: 2.5,
  });
  _close({ actual: layout.clearance, expected: 11.625, label: "clearance" });
  layout.rows.forEach((row, index) => {
    const followingRow = layout.rows[index + 1];
    if (followingRow) {
      assert.ok(
        followingRow.bracketTop - row.bandBottom > 2.5,
        `row ${index} band to bracket paint`,
      );
      assert.ok(
        followingRow.bandTop - row.bracketBottom > 2.5,
        `row ${index} bracket to band paint`,
      );
      assert.ok(
        followingRow.bracketTop - row.bracketBottom > 2.5,
        `row ${index} bracket to bracket paint`,
      );
    }
  });
});

test("each band hugs its own row while the pitch uses the tallest", () => {
  const layout = _layout({ rows: [WRAPPED, SHORT] });
  const [tallRow, shortRow] = layout.rows;
  _close({
    actual: shortRow.textTop - tallRow.textTop,
    expected: 100,
    label: "shared pitch",
  });
  assert.ok(
    shortRow.bandBottom - shortRow.bandTop <
      tallRow.bandBottom - tallRow.bandTop,
    "short row band is shorter",
  );
});
