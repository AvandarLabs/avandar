/** Prose Measurement Ledger painted spans, measured runs, and 12 faces. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getObservationSlotFromFrame } from "../presets/ProseMeasurementLedger/getObservationSlotFromFrame";
import { getSentenceGlyphsFromInput } from "../presets/ProseMeasurementLedger/getSentenceGlyphsFromInput";
import { ProseSemanticRoles } from "../presets/ProseMeasurementLedger/ProseSemanticRoles";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";

const preset = "prose-measurement-ledger";

test("prose measurement ledger checked paint matches Node preflight across setup, travel, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
    [24, 86, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      [
        "copy.context",
        "copy.source",
        "sentence",
        "copy.result",
        "method",
        "reviewState",
      ].forEach((slotId) => {
        assertGeospatialSlotPaint(report.layouts[slotId], markup);
      });
      ProseSemanticRoles.values.forEach((role, index) => {
        const scene = getObservationSlotFromFrame({
          input,
          frame,
          index,
          motion,
          theme,
        });
        assertGeospatialSlotPaint(
          report.layouts[`observations.${role}.label`],
          markup,
        );
        assertGeospatialSlotPaint(
          report.layouts[`observations.${role}.movingLabel`],
          markup,
          { x: scene.x, y: scene.y - 22 },
        );
        assertGeospatialSlotPaint(
          report.layouts[`observations.${role}.value`],
          markup,
          { x: scene.x, y: scene.y },
        );
      });
    });
  });
});

test("prose measurement ledger preserves measured spans across all twelve primary face instances", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: GeneralFitTextFixtures.source(font, weight, 0.04),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: {
                        secondary: {
                          weight,
                          letterSpacing: 0.04,
                          transform: "uppercase",
                        },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const sentence = report.layouts.sentence;
      assert.ok(sentence.profile === "generic");
      assert.equal(sentence.style.font.fontId, font);
      assert.equal(sentence.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(sentence, markup);
      assertGeospatialSlotPaint(report.layouts["copy.context"], markup);
      assertGeospatialSlotPaint(
        report.layouts["observations.subject.value"],
        markup,
      );
    });
  });
});

test("prose measurement ledger measures complete runs across spaces, NFC, and uppercase sharp-s expansions with original UTF-16 ranges", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    fragments: [
      {
        id: "a",
        text: "Cafe\u0301 Straße ",
        role: "subject" as const,
        contentStart: 0,
        contentEnd: 12,
      },
      ...base.fragments.slice(1),
    ],
  };
  const uppercaseSource = getScopedVideoThemeSource({
    outer: getChartSource("figtreeStudio", 1.5),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    secondary: {
                      transform: "uppercase",
                      letterSpacing: 0.05,
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  const theme = makeResolvedVideoThemeFromSource(uppercaseSource);
  const report = fixtures.report(preset, input, uppercaseSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const sentenceLayout = report.layouts.sentence;
  assert.ok(sentenceLayout.profile === "generic");
  const tracking = sentenceLayout.style.tracking;
  assert.ok(tracking > 0);
  const glyphs = getSentenceGlyphsFromInput(input, theme);
  const accented = glyphs.find((glyph) => {
    return glyph.text === "É";
  });
  assert.ok(accented);
  assert.equal(accented.start, 3);
  assert.equal(accented.end, 5);
  const expanded = glyphs.filter((glyph) => {
    return glyph.start === 10 && glyph.end === 11;
  });
  assert.equal(expanded.length, 2);
  assert.deepEqual(
    expanded.map((glyph) => {
      return glyph.text;
    }),
    ["S", "S"],
  );
  assert.equal(expanded[1].x, expanded[0].x + expanded[0].width + tracking);
  const spaceAfter = glyphs.find((glyph) => {
    return glyph.start === 12 && glyph.end === 13;
  });
  assert.ok(spaceAfter);
  assert.equal(spaceAfter.text, " ");
  const nextFragmentFirst = glyphs.find((glyph) => {
    return glyph.start === 13;
  });
  assert.ok(nextFragmentFirst);
  assert.equal(nextFragmentFirst.x, spaceAfter.x + spaceAfter.width + tracking);
  const qualifierMoving = report.layouts["observations.qualifier.movingLabel"];
  assert.equal(qualifierMoving.slot.x, nextFragmentFirst.x);
  const markup = fixtures.render(preset, input, uppercaseSource, 150);
  assertGeospatialSlotPaint(sentenceLayout, markup);
  const subjectUnderlines = [
    ...markup.matchAll(/<path[^>]*data-source-span="subject"[^>]*>/g),
  ];
  assert.equal(subjectUnderlines.length, 12);
});

test("prose measurement ledger rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    fragments: [
      {
        ...base.fragments[0],
        text: "界 site reported ",
        contentStart: 0,
        contentEnd: 6,
      },
      ...base.fragments.slice(1),
    ],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "sentence" && issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "observations.subject.value" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /sentence|observations\.subject\.value/);
});
