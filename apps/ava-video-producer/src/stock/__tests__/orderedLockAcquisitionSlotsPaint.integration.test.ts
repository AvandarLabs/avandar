import assert from "node:assert/strict";
import test from "node:test";
/** Ordered Lock Acquisition painted spans, 12 faces, legacy role, glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";

const preset = "ordered-lock-acquisition";

function _getOrderedPaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, report };
}

type OrderedPaint = ReturnType<typeof _getOrderedPaint>;

function _assertBeforePaint(paint: OrderedPaint) {
  const { input, source, report } = paint;
  const beforeMarkup = fixtures.render(preset, input, source, 36);
  [
    "copy.before",
    "copy.context",
    "resources.0.label",
    "resources.0.id",
    "resources.1.label",
    "resources.1.id",
    "operations.0.label",
    "operations.0.originalOrder.0",
    "operations.0.originalOrder.1",
    "operations.0.requests.0.label",
    "operations.0.requests.0.id",
    "operations.0.requests.1.label",
    "operations.0.requests.1.id",
    "operations.1.label",
    "operations.1.originalOrder.0",
    "operations.1.originalOrder.1",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], beforeMarkup);
  });
  assertGeospatialSlotPaint(
    report.layouts["operations.1.requests.0.label"],
    beforeMarkup,
    { x: 352, y: 400 },
  );
  assertGeospatialSlotPaint(
    report.layouts["operations.1.requests.1.id"],
    beforeMarkup,
    { x: 612, y: 462 },
  );
}

function _assertLiftedPaint(paint: OrderedPaint) {
  const { input, source, report } = paint;
  const liftedMarkup = fixtures.render(preset, input, source, 61);
  assertGeospatialSlotPaint(
    report.layouts["operations.1.requests.1.label"],
    liftedMarkup,
    { x: 612, y: 500 },
  );
  assertGeospatialSlotPaint(
    report.layouts["operations.1.requests.1.id"],
    liftedMarkup,
    { x: 612, y: 562 },
  );
}

function _assertSettledPaint(paint: OrderedPaint) {
  const { input, source, report } = paint;
  const settledMarkup = fixtures.render(preset, input, source, 150);
  [
    "copy.after",
    "copy.context",
    "operations.1.requests.0.label",
    "operations.1.requests.0.id",
    "operations.1.requests.1.label",
    "operations.1.requests.1.id",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("ordered lock acquisition checked paint matches Node preflight across before, lifted, and settled frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const paint = _getOrderedPaint(font);
    _assertBeforePaint(paint);
    _assertLiftedPaint(paint);
    _assertSettledPaint(paint);
  });
});

test("ordered lock acquisition preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    resources: [
      { id: "a\nb", label: "Table A" },
      { id: "  ", label: "Table B" },
    ],
    operations: [
      { id: "one", label: "Operation 1", requestedIds: ["a\nb", "  "] },
      { id: "two", label: "Operation 2", requestedIds: ["  ", "a\nb"] },
    ],
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const resId = report.layouts["resources.0.id"];
      assert.ok(resId.profile === "generic");
      assert.equal(resId.style.font.fontId, font);
      assert.equal(resId.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(resId, markup);
      assertGeospatialSlotPaint(report.layouts["resources.1.id"], markup);
      assertGeospatialSlotPaint(
        report.layouts["operations.0.originalOrder.0"],
        markup,
      );
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("ordered lock acquisition retains large valid Classic data role while generic rejects overflowing literal tiles", () => {
  const input = {
    resources: [
      { id: "RES-ALPHA1", label: "A" },
      { id: "RES-BETA02", label: "B" },
    ],
    operations: [
      { id: "one", label: "P", requestedIds: ["RES-ALPHA1", "RES-BETA02"] },
      { id: "two", label: "Q", requestedIds: ["RES-BETA02", "RES-ALPHA1"] },
    ],
    firstOperationId: "one",
    showOriginalOrder: true,
    copy: { context: "A", before: "A", after: "A" },
  };
  const largeRole = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 48, weight: "700", letterSpacing: 0.4 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, largeRole("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeRole("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeRole("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "operations.0.requests.0.id")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /resources\.0\.id|operations\.0\.requests\.0\.id/);
});

test("ordered lock acquisition rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    resources: [
      { id: "界-1", label: "Table A" },
      { id: "b", label: "Table B" },
    ],
    operations: [
      { id: "one", label: "Operation 1", requestedIds: ["界-1", "b"] },
      { id: "two", label: "Operation 2", requestedIds: ["b", "界-1"] },
    ],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "resources.0.id" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /resources\.0\.id/);
});
