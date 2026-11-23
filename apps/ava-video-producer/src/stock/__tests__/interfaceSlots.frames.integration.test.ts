import assert from "node:assert/strict";
import test from "node:test";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import {
  INTERFACE_PRESETS,
  getInterfaceReport,
  getInterfaceSource,
  renderInterface,
} from "./interfaceSlots.fixtures";

for (const preset of INTERFACE_PRESETS) {
  test(`${preset} every frame keeps report source spans and authored baselines`, () => {
    const input = stockContracts[preset].defaultInput;
    const source = getInterfaceSource();
    const report = getInterfaceReport(preset, input, source);
    assert.equal(report.ok, true);
    for (const frame of [0, 12, 23, 40, 55, 70, 100, 113, 135, 150]) {
      const markup = renderInterface(preset, input, source, frame);
      const texts = [...markup.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)];
      assert.equal(texts.length, Object.keys(report.layouts).length);
      for (const [, attributes, content] of texts) {
        const id = attributes.match(/data-text-slot="([^"]+)"/)?.[1];
        assert.ok(id);
        const layout = report.layouts[id];
        assert.equal(layout.profile, "generic");
        if (layout.profile !== "generic") {
          continue;
        }
        const spans = [
          ...content.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/g),
        ];
        assert.ok(spans.length);
        const y = Number(spans[0][1].match(/\by="([^"]+)"/)?.[1]);
        assert.equal(y, layout.slot.y);
        // Counters paint the current run while reserving the complete envelope.
        if (["selectedCount", "progress"].includes(id)) {
          continue;
        }
        const line = layout.layout.lines[0];
        const presentation = getTextPresentationFromRun({
          style: layout.style,
          run: line.run,
        });
        assert.equal(presentation.profile, "generic");
        if (presentation.profile !== "generic") {
          continue;
        }
        assert.equal(spans.length, presentation.spans.length);
        const anchorOffset =
          layout.slot.anchor === "end"
            ? line.run.advance
            : layout.slot.anchor === "middle"
              ? line.run.advance / 2
              : 0;
        spans.forEach((span, index) => {
          const expected = presentation.spans[index];
          assert.equal(
            Number(span[1].match(/\bx="([^"]+)"/)?.[1]),
            layout.slot.x - anchorOffset + expected.x,
          );
          assert.equal(
            Number(span[1].match(/\by="([^"]+)"/)?.[1]),
            layout.slot.y + expected.y,
          );
          const family = span[1]
            .match(/font-family="([^"]+)"/)?.[1]
            .replaceAll("&quot;", '"')
            .replaceAll("&#x27;", "'")
            .replaceAll("&amp;", "&");
          assert.equal(family, expected.fontFamily);
        });
      }
    }
  });
}

test("scoped title transforms retain original ranges and reveal grouping inside the masks", () => {
  const source = getScopedVideoThemeSource({
    outer: getInterfaceSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    title: {
                      family: "inter",
                      weight: "400",
                      transform: "uppercase",
                      letterSpacing: -0.01,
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
  const input = { words: [{ word: "ß A", accented: true }], showArrow: false };
  const report = getInterfaceReport("word-reveal", input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const layout = report.layouts["words.0.word"];
  assert.equal(layout.profile, "generic");
  if (layout.profile === "generic") {
    assert.equal(layout.layout.originalText, "ß A");
    assert.deepEqual(
      layout.layout.lines[0].run.graphemes.map((grapheme) => {
        return [grapheme.start, grapheme.end];
      }),
      [
        [0, 1],
        [0, 1],
        [1, 2],
        [2, 3],
      ],
    );
    assert.equal(layout.slot.fontSize, 91);
  }
  assert.match(
    renderInterface("word-reveal", input, source),
    /aria-label="ß A"/,
  );
  const theme = makeResolvedVideoThemeFromSource(source);
  assert.equal(theme.semantic.text.graphic.title.fontId, "inter");
});
