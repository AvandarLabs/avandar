import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { getGeneralSlots, renderGeneral } from "./generalWrappedSlots.fixtures";

test("attribution heading ink clears the actor circle's native half-pixel outline", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, individual: "W".repeat(48) },
  };
  ["arial", "figtreeStudio"].forEach((font) => {
    const source = getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { lineHeight: 3.7 } } } },
              },
            },
          },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "actor-attribution-split",
      revision: 0,
      slots: getGeneralSlots("actor-attribution-split", input, font, source),
    });
    if (font === "arial") {
      assert.equal(report.ok, true);
      assert.doesNotThrow(() => {
        return renderGeneral(
          "actor-attribution-split",
          font,
          150,
          input,
          source,
        );
      });
    } else {
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "copy.individual" &&
            issue.reason === "height-overflow"
          );
        }),
      );
      assert.throws(() => {
        return renderGeneral(
          "actor-attribution-split",
          font,
          150,
          input,
          source,
        );
      }, /copy.individual/);
    }
  });
});
test("elliptical premise corners reject a low second line outside the actual rounded box", () => {
  const original = stockContracts["argument-bridge"].defaultInput;
  const input = {
    ...original,
    premises: original.premises.map((premise) => {
      return { ...premise, text: `${"W".repeat(20)} ${"W".repeat(20)}` };
    }),
  };
  ["arial", "figtreeStudio"].forEach((font) => {
    const source = getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  corner: { cell: 9999 },
                  text: { graphic: { data: { lineHeight: 7.5 } } },
                },
              },
            },
          },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "argument-bridge",
      revision: 0,
      slots: getGeneralSlots("argument-bridge", input, font, source),
    });
    if (font === "arial") {
      assert.equal(report.ok, true);
      const markup = renderGeneral("argument-bridge", font, 150, input, source);
      assert.match(markup, /rx="9999"/);
      assert.match(markup, /dy="105"/);
    } else {
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "premises.0.text" &&
            issue.field === "availableBounds"
          );
        }),
      );
    }
  });
});
