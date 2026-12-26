import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  createGraphicTextPatch,
  drawStock,
  getSourceWithThemePatch,
} from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSpliceGeometryFromInputAndFrame } from "./getSpliceGeometryFromInputAndFrame";
import { DEFAULT_INPUT } from "./PipelineStepSplice.fixtures";
import { PreviewLiteralValue } from "./PreviewLiteralValue";
import { SpliceModule } from "./SpliceModule/SpliceModule";
import type { ReactNode } from "react";

const SETTLED_FRAME = 151;
const REQUEST = {
  preset: "pipeline-step-splice",
  schemaVersion: 1,
  input: DEFAULT_INPUT,
} as const;
const ROUGH_PATCH = {
  other: {
    video: {
      semantic: {
        sketch: { box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
      },
    },
  },
};
const FIGTREE_ROUGH = getSourceWithThemePatch("figtree-studio", ROUGH_PATCH);

// Hashes of the authored opening frames, including the fading preview panel.
const OPENING_PAINT = {
  classic: {
    98: "8e7bd86affe633fa3e08d075acd6c8ea9c86eebf75159bb3c641bb466d32c4be",
    99: "5b5a7c16e263e659bc12a60b71185fd27cb9c1ce6cda8463efcb96216088f1e8",
  },
  "figtree-studio": {
    98: "ebde74ebf25a6bee170add0e4ec92f10a5fac173d1dc4563ebca89eac63a219a",
    99: "0c442cbd78486f7e21c886d190167c8f284411c65b850415bd31c833fd63f0aa",
  },
  "inter-studio": {
    98: "a1453b5ae402de88f293b8f9c1820bcee5db9a9d1252e5bad2bad4872fe0ad5f",
    99: "2f4ca4bdb0b1c1fb324838eb70a9926f2b9568597308128b64c4b85eb415eeb6",
  },
} as const;

Object.entries(OPENING_PAINT).forEach(([themeId, hashes]) => {
  test(`Pipeline Step Splice preserves the opening paint and admission in ${themeId}`, () => {
    const source = getSourceWithThemePatch(themeId, {});
    ([98, 99] as const).forEach((frame) => {
      const report = getRenderedTextFitReport({
        request: REQUEST,
        outerSource: source,
        frames: [frame],
      });
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const markup = drawStock(REQUEST, source, frame);
      assert.equal(
        createHash("sha256").update(markup).digest("hex"),
        hashes[frame],
      );
    });
  });
});

test("Pipeline Step Splice rejects output inside the canvas but past the settled panel edge", () => {
  const source = getSourceWithThemePatch(
    "figtree-studio",
    createGraphicTextPatch({ value: { size: "28.5px" } }),
  );
  const input = {
    ...DEFAULT_INPUT,
    preview: { ...DEFAULT_INPUT.preview, outputValue: "W".repeat(30) },
  };
  const request = { ...REQUEST, input };
  const report = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [SETTLED_FRAME],
  });
  const issue = report.issues.find(({ slotId }) => {
    return slotId === "preview.outputValue";
  });
  assert.equal(report.ok, false);
  assert.equal(issue?.reason, "word-overflow");
  assert.equal(issue.field, "availableBounds");
  assert.deepEqual(issue.fieldPath, ["preview", "outputValue"]);
  assert.ok(
    issue.requiredBounds &&
      issue.requiredBounds.xMax > 895.5 &&
      issue.requiredBounds.xMax < 960,
  );
  assert.ok(issue.requiredWidth && issue.requiredWidth < issue.availableWidth);
  assert.throws(() => {
    return drawStock(request, source, SETTLED_FRAME);
  }, /preview\.outputValue: word-overflow/u);
});

test("Pipeline Step Splice preflight names the rough step card and preview value fields", () => {
  const report = getRenderedTextFitReport({
    request: REQUEST,
    outerSource: FIGTREE_ROUGH,
    frames: [SETTLED_FRAME],
  });
  assert.equal(report.ok, false);
  const witnesses = [
    { slotId: "steps.1.label", fieldPath: ["steps", 1, "label"] },
    { slotId: "preview.inputValue", fieldPath: ["preview", "inputValue"] },
  ];
  witnesses.forEach(({ slotId, fieldPath }) => {
    const issue = report.issues.find((candidate) => {
      return candidate.slotId === slotId;
    });
    assert.equal(issue?.reason, "unsupported-geometry");
    assert.equal(issue.field, "sketch.box");
    assert.deepEqual(issue.fieldPath, fieldPath);
  });
});

function InsertedCard(): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const step = getSpliceGeometryFromInputAndFrame({
    input: DEFAULT_INPUT,
    frame: SETTLED_FRAME,
    motion,
  })[1];
  return (
    <SpliceModule
      step={step}
      index={1}
      frame={SETTLED_FRAME}
      accent="#aabbcc"
    />
  );
}

function _drawRoughChild(child: ReactNode): string {
  return renderToStaticMarkup(
    <VideoThemeProvider source={FIGTREE_ROUGH} element="none">
      {child}
    </VideoThemeProvider>,
  );
}

test("Pipeline Step Splice drawing refuses the inserted step label inside a rough card", () => {
  assert.throws(() => {
    return _drawRoughChild(<InsertedCard />);
  }, /steps\.1\.label: unsupported-geometry/u);
});

test("Pipeline Step Splice drawing refuses the input value inside a rough panel", () => {
  assert.throws(() => {
    return _drawRoughChild(
      <PreviewLiteralValue
        value={DEFAULT_INPUT.preview.inputValue}
        isOutput={false}
        y={468}
        color="#aabbcc"
        container={{
          left: 64,
          top: 416,
          width: 832,
          height: 154,
          radius: 5,
          stroke: 0.5,
        }}
      />,
    );
  }, /preview\.inputValue: unsupported-geometry/u);
});

test("Pipeline Step Splice Classic still admits and draws its rough boxes", () => {
  const source = getSourceWithThemePatch("classic", ROUGH_PATCH);
  const report = getRenderedTextFitReport({
    request: REQUEST,
    outerSource: source,
    frames: [SETTLED_FRAME],
  });
  assert.equal(report.ok, true);
  assert.match(
    drawStock(REQUEST, source, SETTLED_FRAME),
    /data-rough-box="2"/u,
  );
});
