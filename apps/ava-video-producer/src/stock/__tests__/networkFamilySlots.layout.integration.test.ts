import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { FitText } from "../primitives/FitText/FitText";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getNetworkFamilySource } from "./networkFamilySlots.fixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";
import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";

test("a generic fitted primitive annotates only an explicitly supplied slot identity", () => {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getNetworkFamilySource(),
      element: "none",
      children: createElement(FitText, {
        text: "Route",
        fontSize: 12,
        width: 200,
        maxLines: 1,
        x: 0,
        y: 20,
      }),
    }),
  );
  assert.doesNotMatch(markup, /data-text-slot=/);
});

function _draw(
  request: StockRequest,
  source: VideoThemeSource,
  frame: number,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}

function _getExpectedPose(
  body: (typeof stockContracts)["orbital-system"]["defaultInput"]["bodies"][number],
  frame: number,
): { x: number; y: number } {
  const angle =
    (((((frame - body.phase) % 180) + 180) % 180) / 180) * Math.PI * 2;
  const rotation = (body.angle * Math.PI) / 180;
  const x = body.rx * Math.cos(angle);
  const y = body.ry * Math.sin(angle);
  return {
    x: 480 + x * Math.cos(rotation) - y * Math.sin(rotation),
    y: 298 + x * Math.sin(rotation) + y * Math.cos(rotation) - 27,
  };
}

test("Orbital System paints the measured baseline at each authored orbital pose", () => {
  const input = stockContracts["orbital-system"].defaultInput;
  const request = { preset: "orbital-system", input } as const;
  const source = getNetworkFamilySource();
  [0, 45, 120, 179].forEach((frame) => {
    const report = getRenderedTextFitReport({
      request,
      outerSource: source,
      frames: [frame],
    });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const markup = _draw(request, source, frame);
    input.bodies.forEach((body, index) => {
      const id = "bodies." + index + ".label";
      const layout = report.layouts[id];
      assert.ok(layout?.profile === "generic");
      const expected = _getExpectedPose(body, frame);
      assert.equal(layout.slot.x, expected.x);
      assert.equal(layout.slot.y, expected.y);
      const painted = [
        ...markup.matchAll(
          /<text[^>]*data-text-slot="([^"]+)"[^>]*><tspan x="([^"]+)" y="([^"]+)"/g,
        ),
      ].find((match) => {
        return match[1] === id;
      });
      const line = layout.layout.lines[0];
      assert.ok(line && painted);
      const presentation = getTextPresentationFromRun({
        style: layout.style,
        run: line.run,
      });
      assert.ok(presentation.profile === "generic");
      const first = presentation.spans[0];
      assert.ok(first);
      assert.equal(
        Number(painted[2]),
        layout.slot.x - line.run.advance / 2 + first.x,
      );
      assert.equal(Number(painted[3]), layout.slot.y + first.y);
    });
  });
});

test("the JetBrains route summary reports its own card once and paints both arrow lines", () => {
  const preset = "node-traversal";
  const dense = stockContracts[preset].fixtures.find(({ id }) => {
    return id === "dense";
  });
  assert.ok(dense);
  const request = {
    preset,
    input: {
      ...dense.input,
      nodes: dense.input.nodes.map((node, index) => {
        return {
          ...node,
          label: "MMMMMMM" + index,
        };
      }),
    },
  } as const;
  const source = getNetworkFamilySource("jetbrainsMono");
  const bounds: Array<StockTextRectangle | undefined> = [];
  const report = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [120],
    onSlot: (slot) => {
      if (slot.slotId === "header.route") {
        bounds.push(slot.availableBounds);
      }
    },
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const measured = report.layouts["header.route"];
  assert.ok(measured?.profile === "generic");
  assert.equal(measured.slot.role.fontId, "jetbrainsMono");
  assert.equal(measured.slot.fontSize, 12);
  assert.deepEqual(bounds, [
    { x: 520.515625, y: 44.5, width: 374.96875, height: 59 },
  ]);
  assert.deepEqual(measured.slot.availableBounds, bounds[0]);
  const lines = [
    "MMMMMMM0 → MMMMMMM1 → MMMMMMM2 → MMMMMMM3 →",
    "MMMMMMM4 → MMMMMMM5 → MMMMMMM6",
  ];
  assert.deepEqual(
    measured.layout.lines.map(({ text }) => {
      return text;
    }),
    lines,
  );
  const markup = _draw(request, source, 120);
  assert.ok(markup.includes('data-text-slot="header.route"'));
  lines.forEach((line) => {
    return assert.ok(markup.includes(line));
  });
});
