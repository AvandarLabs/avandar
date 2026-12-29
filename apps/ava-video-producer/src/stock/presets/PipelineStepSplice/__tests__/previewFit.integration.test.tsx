import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  createGraphicTextPatch,
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSpliceGeometryFromInputAndFrame } from "../getSpliceGeometryFromInputAndFrame";
import { DEFAULT_INPUT } from "../PipelineStepSplice.fixtures";
import { PreviewLiteralValue } from "../PreviewLiteralValue";
import { SpliceModule } from "../SpliceModule/SpliceModule";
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

// Hashes of two frames of the opening preview panel, before its first value.
const OPENING_PAINT = {
  classic: {
    98: "63d681552ba85ba71c92a8abfdcb346ad2b55c7523325579bd4200250e5eda9e",
    99: "46e0fb8e6fb7e2541fbf0934dd86d807f8512b474e50014a5adba7aeba430730",
  },
  "figtree-studio": {
    98: "a302e00299c0068287e171832302a7a7bda2ed521652cb04f372a91dd464f0fc",
    99: "7affcc43ee2c430c333f4b2d81c93b3c7e32322775b00323f461432c733ef1bb",
  },
  "inter-studio": {
    98: "60287a45a86243603c405e37ef282bcb516195c7b1e082691119f7046ed4b6f6",
    99: "8bcc6eda608e5bb34a3ab8fcf50621a6d58c1310b8ac504e3fe8f8ef417828f9",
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
  return <SpliceModule step={step} index={1} opacity={1} accent="#aabbcc" />;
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
