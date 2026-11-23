import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { GeometryDetailBudget } from "../presets/GeometryDetailBudget/GeometryDetailBudget";
import { geometryDetailBudgetContract as contract } from "../presets/GeometryDetailBudget/GeometryDetailBudget.contract";
import { DEFAULT_INPUT } from "../presets/GeometryDetailBudget/GeometryDetailBudget.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import type { Input } from "../presets/GeometryDetailBudget/GeometryDetailBudget.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["geometry-detail-budget"].textLayout;
  assert.ok(capability, "detail declares every painted string without React");
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _render(input: Input, source = getChartSource(), frame = 150) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(GeometryDetailBudget, {
        input,
        frame,
        accent: "#3caeff",
        id: "detail",
      }),
    }),
  );
}
test("detail sharp trace clearance encloses the actual default miter joins", () => {
  const input: Input = {
    ...DEFAULT_INPUT,
    vertices: [
      [5, 95],
      [50, 5],
      [95, 95],
    ],
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { stroke: { default: 20, emphasis: 20, hairline: 20 } },
            },
          },
        },
      ],
    },
  });
  const original = _slots(input, source).find((slot) => {
    return slot.slotId === "labels.original";
  })!;
  assert.ok(original.availableBounds);
  assert.ok(
    original.availableBounds.y + original.availableBounds.height <=
      178 - 10 * Math.sqrt(5),
  );
});
test("detail split clearance includes literal width two and the resolved Edge cap", () => {
  const input: Input = {
    ...DEFAULT_INPUT,
    vertices: [
      [5, 95],
      [50, 5],
      [95, 95],
    ],
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          components: {
            Edge: { defaultProps: { cap: "square", strokeWidth: 99 } },
          },
          other: {
            video: {
              semantic: {
                stroke: {
                  default: 0.1,
                  emphasis: 0.1,
                  hairline: 0.1,
                  scale: 4,
                },
              },
            },
          },
        },
      ],
    },
  });
  const original = _slots(input, source).find((slot) => {
    return slot.slotId === "labels.original";
  })!;
  assert.ok(original.availableBounds);
  const bottom = original.availableBounds.y + original.availableBounds.height;
  assert.ok(bottom <= 178 - 4 * Math.sqrt(5));
  assert.ok(bottom >= 162);
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source),
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = _render(input, source, 70);
  const paths =
    markup.match(/<path\b[^>]*d="M78 502 L240 178 L402 502"[^>]*>/g) ?? [];
  assert.ok(
    paths.some((path) => {
      return (
        path.includes('stroke-width="8"') &&
        path.includes('stroke-linecap="square"')
      );
    }),
  );
  assert.ok(
    paths.every((path) => {
      return (
        !path.includes("stroke-linejoin") && !path.includes("stroke-miterlimit")
      );
    }),
  );
});
test("detail resolved Edge-only roughness fails closed while classic admission remains unchanged", () => {
  const patch = {
    components: { Edge: { defaultProps: { sketch: "$sketch.profile.rough" } } },
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: { patches: [patch] },
  });
  const theme = makeResolvedVideoThemeFromSource(source);
  assert.equal(theme.semantic.sketch.shape.roughness, 0);
  assert.equal(theme.components.Edge.sketch.roughness, 3);
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(DEFAULT_INPUT, source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "labels.original" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.throws(() => {
    return _render(DEFAULT_INPUT, source);
  }, /unsupported-geometry/);
  const classic = getScopedVideoThemeSource({
    outer: getChartSource("arial"),
    inner: { patches: [patch] },
  });
  assert.equal(
    getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots: _slots(DEFAULT_INPUT, classic),
    }).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, classic);
  });
});
