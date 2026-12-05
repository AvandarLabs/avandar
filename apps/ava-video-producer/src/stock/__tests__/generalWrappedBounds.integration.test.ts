import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { getGeneralSlots, renderGeneral } from "./generalWrappedSlots.fixtures";

function _getAttributionHeadingSource(font: string) {
  return getScopedVideoThemeSource({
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
}

test("attribution heading ink clears the actor circle's native half-pixel outline", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, individual: "W".repeat(48) },
  };
  ["arial", "figtreeStudio"].forEach((font) => {
    const source = _getAttributionHeadingSource(font);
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
