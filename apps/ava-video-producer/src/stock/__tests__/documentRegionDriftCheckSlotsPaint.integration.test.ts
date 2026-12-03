import assert from "node:assert/strict";
import test from "node:test";
/** Document Region Drift Check painted spans, 12 faces, legacy, glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";

const preset = "document-region-drift-check";

test("document region drift check checked paint matches Node preflight across review and matched branches", () => {
  const reviewInput = stockContracts[preset].defaultInput;
  const matchedInput = stockContracts[preset].fixtures[3].input;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const reviewReport = fixtures.report(preset, reviewInput, source);
    assert.equal(
      reviewReport.ok,
      true,
      `${font}:${JSON.stringify(reviewReport.issues)}`,
    );
    [24, 85, 150].forEach((frame) => {
      const markup = fixtures.render(preset, reviewInput, source, frame);
      Object.values(reviewReport.layouts).forEach((layout) => {
        assertGeospatialSlotPaint(layout, markup);
      });
    });

    const matchedReport = fixtures.report(preset, matchedInput, source);
    assert.equal(
      matchedReport.ok,
      true,
      `${font}/matched:${JSON.stringify(matchedReport.issues)}`,
    );
    const matchedMarkup = fixtures.render(preset, matchedInput, source, 150);
    Object.values(matchedReport.layouts).forEach((layout) => {
      assertGeospatialSlotPaint(layout, matchedMarkup);
    });
  });
});

test("document region drift check preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    saved: {
      ...stockContracts[preset].defaultInput.saved,
      header: " Site\tItems ",
      fingerprint: "FP\nA",
    },
    current: {
      ...stockContracts[preset].defaultInput.current,
      header: " Site\tItems ",
      fingerprint: "FP\nB",
    },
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
      const savedHeader = report.layouts["saved.header"];
      assert.ok(savedHeader.profile === "generic");
      assert.equal(savedHeader.style.font.fontId, font);
      assert.equal(savedHeader.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(savedHeader, markup);
      assertGeospatialSlotPaint(report.layouts["current.header"], markup);
      assertGeospatialSlotPaint(report.layouts["saved.fingerprint"], markup);
      assertGeospatialSlotPaint(report.layouts["current.fingerprint"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("document region drift check retains large valid Classic data role while generic rejects overflowing tags", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    saved: { ...base.saved, header: "LONG-SAVED-HEADER", fingerprint: "FP-A" },
    current: {
      ...base.current,
      header: "LONG-CURRENT-HEADER",
      fingerprint: "FP-B",
    },
    labels: {
      saved: "S",
      current: "C",
      matched: "M",
      review: "R",
      geometry: "G",
    },
    copy: { context: "A", source: "B", result: "C" },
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
    genericReport.issues.some(propEq("slotId", "saved.header")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /saved\.header/);
});

test("document region drift check rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    saved: { ...base.saved, header: "界 header" },
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "saved.header" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /saved\.header/);
});
