/** Utterance To Model Draft painted spans, measured runs, and 12 faces. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getPhrasePositionsFromSentenceParts } from "../presets/UtteranceToModelDraft/getPhrasePositionsFromSentenceParts";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";

const preset = "utterance-to-model-draft";

test("utterance to model draft checked paint matches Node preflight across setup, copy lift, and settled frames", () => {
  const inputs = [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ];
  inputs.forEach((input) => {
    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
      [24, 55, 150].forEach((frame) => {
        const markup = fixtures.render(preset, input, source, frame);
        Object.values(report.layouts).forEach((layout) => {
          assertGeospatialSlotPaint(layout, markup);
        });
      });
    });
  });
});

test("utterance to model draft preserves measured spans across all twelve primary face instances", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const part0 = report.layouts["sentenceParts.0"];
      assert.ok(part0.profile === "generic");
      assert.equal(part0.style.font.fontId, font);
      assert.equal(part0.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(part0, markup);
      assertGeospatialSlotPaint(report.layouts["copy.source"], markup);
      assertGeospatialSlotPaint(
        report.layouts["draft.entities.0.label"],
        markup,
      );
      assertGeospatialSlotPaint(report.layouts["review.status"], markup);
    });
  });
});

test("utterance to model draft measures complete runs across spaces, NFC, and uppercase sharp-s expansions", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    sentenceParts: [
      { id: "tool", text: "Cafe\u0301 Straße" },
      { id: "relation", text: " belongs to " },
      { id: "workshop", text: "a workshop" },
      { id: "stop", text: "." },
    ],
    draft: {
      ...base.draft,
      entities: [
        { ...base.draft.entities[0], label: "Straße" },
        base.draft.entities[1],
      ],
    },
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
                    data: {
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
  const part0Layout = report.layouts["sentenceParts.0"];
  assert.ok(part0Layout.profile === "generic");
  const tracking = part0Layout.style.tracking;
  assert.ok(tracking > 0);
  const positions = getPhrasePositionsFromSentenceParts(
    input.sentenceParts,
    theme,
  );
  assert.equal(positions[0].start, 0);
  assert.equal(positions[0].end, 12);
  assert.equal(positions[1].start, 12);
  assert.equal(positions[1].end, 24);
  assert.equal(
    Math.abs(
      positions[1].x - (positions[0].x + positions[0].width + tracking),
    ) < 1e-9,
    true,
  );
  assert.equal(
    Math.abs(
      positions[2].x - (positions[1].x + positions[1].width + tracking),
    ) < 1e-9,
    true,
  );
  const expanded = part0Layout.layout.lines[0].run.graphemes.filter((glyph) => {
    return glyph.start === 10 && glyph.end === 11;
  });
  assert.deepEqual(
    expanded.map((glyph) => {
      return glyph.text;
    }),
    ["S", "S"],
  );
  const markup = fixtures.render(preset, input, uppercaseSource, 150);
  assertGeospatialSlotPaint(part0Layout, markup);
  assertGeospatialSlotPaint(report.layouts["sentenceParts.1"], markup);
  assertGeospatialSlotPaint(report.layouts["sentenceParts.2"], markup);
});

test("utterance to model draft preserves mid-word capitalize complete runs without re-shaping fragments", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    sentenceParts: [
      { id: "tool", text: "cat" },
      { id: "relation", text: "walk" },
      { id: "workshop", text: "er" },
    ],
    draft: {
      ...base.draft,
      entities: [
        { ...base.draft.entities[0], label: "cat", partId: "tool" },
        { ...base.draft.entities[1], label: "er", partId: "workshop" },
      ],
      relationships: [
        {
          ...base.draft.relationships[0],
          label: "walk",
          partId: "relation",
        },
      ],
    },
  };
  const capitalizeSource = getScopedVideoThemeSource({
    outer: getChartSource("figtreeStudio", 1.5),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { data: { transform: "capitalize" } } },
              },
            },
          },
        },
      ],
    },
  });
  const theme = makeResolvedVideoThemeFromSource(capitalizeSource);
  const report = fixtures.report(preset, input, capitalizeSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const positions = getPhrasePositionsFromSentenceParts(
    input.sentenceParts,
    theme,
  );
  const markup = fixtures.render(preset, input, capitalizeSource, 150);
  const paintedParts = [0, 1, 2].map((index) => {
    const layout = report.layouts[`sentenceParts.${index}`];
    assert.ok(layout.profile === "generic");
    assertGeospatialSlotPaint(layout, markup);
    assert.ok(
      Math.abs(layout.layout.lines[0].run.advance - positions[index].width) <
        1e-9,
    );
    return layout.layout.lines[0].text;
  });
  assert.deepEqual(paintedParts, ["Cat", "walk", "er"]);
  const paintedText = paintedParts.join("");
  assert.equal(paintedText, "Catwalker");
  const renderedSpans = [0, 1, 2].map((index) => {
    const match = markup.match(
      new RegExp(
        `<text[^>]*data-text-slot="sentenceParts\\.${index}"[^>]*>(.*?)</text>`,
        "s",
      ),
    );
    assert.ok(match, `sentenceParts.${index}`);
    return [...match[1].matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)]
      .map((span) => {
        return span[1];
      })
      .join("");
  });
  assert.deepEqual(renderedSpans, ["Cat", "walk", "er"]);
  assert.ok(
    markup.includes(`d="M${positions[1].x} 123 h${positions[1].width}"`),
  );
});

test("utterance to model draft rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    sentenceParts: [
      { id: "tool", text: "界 tool" },
      ...base.sentenceParts.slice(1),
    ],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "sentenceParts.0" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /sentenceParts\.0|draft\.entities\.0\.copy/);
});
