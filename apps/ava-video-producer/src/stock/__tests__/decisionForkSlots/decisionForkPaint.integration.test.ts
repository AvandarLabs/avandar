import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextFitReportFromContent } from "../../contracts/stockTextLayout/getTextFitReportFromContent";
import { decisionForkFixtures } from "../../presets/DecisionFork/DecisionFork.fixtures";
import { ForkLabel } from "../../presets/DecisionFork/ForkLabel/ForkLabel";
import { DecisionForkPaintAssertions } from "./DecisionForkPaintAssertions";
import { DecisionForkTestFixtures } from "./DecisionForkTestFixtures";

const {
  contract: CONTRACT,
  slots: _slots,
  render: _render,
  gapSource: _gapSource,
} = DecisionForkTestFixtures;
const { decode: _decode, assertPaint: _assertPaint } =
  DecisionForkPaintAssertions;

test("fork fixture paint matches full-state runs or names Circuit’s rounded-card boundary", () => {
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    [
      ...CONTRACT.fixtures.filter(({ id }) => {
        return id !== "dense";
      }),
      ...decisionForkFixtures,
    ].forEach(({ id, input }) => {
      if (font === "jetbrainsMono" && id === "dense") {
        const report = getTextFitReportFromContent({
          item: "decision-fork",
          revision: 0,
          slots: _slots(input, font, _gapSource(font)),
        });
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some(({ slotId, reason }) => {
            return (
              slotId === "branches.0.outcome" && reason === "word-overflow"
            );
          }),
          JSON.stringify(report.issues),
        );
        assert.throws(() => {
          return _render(input, font, 150, _gapSource(font));
        }, /branches.0.outcome/);
      } else {
        _assertPaint(input, font);
      }
    });
  });
});

test("standalone fork size override, question role, fill and middle anchor use measured lines", () => {
  const source = _gapSource("inter");
  const text = "  Wide  words  ";
  const base = _slots(CONTRACT.defaultInput, "inter", source)[0];
  const slot = {
    ...base,
    text,
    x: 123,
    y: 45,
    fontSize: 20,
    width: 80,
    availableBounds: undefined,
  };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(measured.ok && measured.value.profile === "generic");
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(ForkLabel, {
        text,
        x: 123,
        y: 45,
        width: 80,
        size: 20,
        role: "question",
        fill: "#123456",
        slotId: "override",
      }),
    }),
  );
  assert.match(markup, /fill="#123456"/);
  const spans = [
    ...markup.matchAll(/<tspan x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/tspan>/gs),
  ].map((match) => {
    return [Number(match[1]), Number(match[2]), _decode(match[3])];
  });
  assert.deepEqual(
    spans,
    measured.value.layout.lines.flatMap((line, index) => {
      return line.run.graphemes.map((glyph) => {
        return [
          123 - line.run.advance / 2 + glyph.x,
          45 + index * 28,
          glyph.text,
        ];
      });
    }),
  );
  assert.equal(
    measured.value.layout.lines
      .map(({ run }) => {
        return run.text;
      })
      .join(""),
    text,
  );
});

test("all twelve admitted primary weights paint fork roles at their authored sizes", () => {
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: _gapSource(font),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: Object.fromEntries(
                        ["question", "choice", "secondary"].map((role) => {
                          return [
                            role,
                            {
                              weight,
                              letterSpacing: 0.01,
                              numeric: "tabular-nums",
                            },
                          ];
                        }),
                      ),
                    },
                  },
                },
              },
            },
          ],
        },
      });
      _assertPaint(CONTRACT.defaultInput, font, source);
    });
  });
});
