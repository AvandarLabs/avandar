/** Semantic rendering tests for contact-window-overlap. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { StockGraphic } from "../../../stock/StockGraphic/StockGraphic";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ContactWindowOverlap } from "./ContactWindowOverlap";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "./ContactWindowOverlap.fixtures";
import type { PresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>) {
  return renderToStaticMarkup(
    createElement(ContactWindowOverlap, {
      frame,
      input,
      accent: "#65d6ad",
      id: "semantic",
    }),
  );
}
test("default contact hold frame has two overlapping records and an unknown state", () => {
  const markup = _render({ frame: 150 });
  assert.equal((markup.match(/data-overlap="true"/g) ?? []).length, 2);
  assert.match(markup, /data-state="unknown"/);
});

import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { contactWindowOverlapContract } from "./ContactWindowOverlap.contract";
import { inputSchema, type Input } from "./ContactWindowOverlap.schema";

function _assertRecordGeometryAcrossFrames(
  input: (typeof fixtures)[number]["input"],
): void {
  [24, 36, 60, 84, 108, 150].forEach((frame) => {
    const scene = _render({ frame: frame, input: input });
    Array.from(
      scene.matchAll(
        /<rect[^>]* x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)"/g,
      ),
    ).forEach(([, x, y, width, height]) => {
      assert.ok(Number(x) >= 280 && Number(x) + Number(width) <= 910);
      assert.ok(Number(y) >= 85 && Number(y) + Number(height) <= 465);
    });
  });
}

const textLayoutOptions = {
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: ["id"],
  getVisibleTexts: ({ input }: Readonly<{ input: Input }>) => {
    return [
      input.sceneLabel,
      input.axis.venueLabel,
      input.axis.unitLabel,
      input.investigationWindow.label,
      ...input.records.map(prop("label")),
      ...Object.values(input.copy),
    ];
  },
} satisfies Pick<
  PresetAssertions<Input>,
  | "inputSchema"
  | "fixtures"
  | "render"
  | "excludedTextFields"
  | "getVisibleTexts"
>;
registerStockPresetAssertions({
  ...textLayoutOptions,
  defaultInput: DEFAULT_INPUT,
  invalidInputs,
  contract: contactWindowOverlapContract,
});
registerStockTextLayoutAssertions(textLayoutOptions);

test("partial, containing and exact intersections have correct geometry while endpoint touches stay empty", () => {
  const input = fixtures[2].input;
  const markup = _render({ frame: 150, input: input });
  const spans = Array.from(
    markup.matchAll(
      /<rect\b[^>]*\bdata-overlap="true" data-overlap-person="([^"]*)" x="([^"]*)" y="([^"]*)" width="([^"]*)" height="20"/g,
    ),
  );
  assert.deepEqual(
    spans.map((match) => {
      return match[1];
    }),
    ["p0", "p1", "p2"],
  );
  assert.deepEqual(
    spans.map((match) => {
      return Number(match[4]);
    }),
    [63, 189, 189],
  );
  assert.deepEqual(
    spans.map((match) => {
      return Number(match[2]);
    }),
    [469, 469, 469],
  );
  assert.equal((markup.match(/data-state="none"/g) ?? []).length, 2);
  assert.match(markup, /<text data-overlap-count="0"[^>]*>3\/6<\/text>/u);
  assert.match(markup, /<text data-overlap-count="1"[^>]*>2\/6<\/text>/u);
  assert.match(markup, /<text data-overlap-count="2"[^>]*>1\/6<\/text>/u);
  assert.equal((markup.match(/data-state="unknown"/g) ?? []).length, 1);
  assert.doesNotMatch(
    _render({ frame: 150, input: fixtures[1].input }),
    /data-overlap="true"|data-interval=/,
  );
  _assertRecordGeometryAcrossFrames(input);
  const stencil = (frame: number) => {
    return _render({ frame: frame, input: input }).match(
      /data-window="stencil" x="[^"]*" y="([^"]*)"/,
    )?.[1];
  };
  assert.equal(stencil(36), "85");
  assert.equal(stencil(108), "195");
  assert.doesNotMatch(
    _render({ frame: 150, input: { ...input, showOverlapFractions: false } }),
    /data-overlap-count=/,
  );
});

const UNBOUNDED_NATIVE_CASES = [
  {
    role: "body",
    size: "355",
    expected: [
      [
        "ledger.2.count",
        /<text data-overlap-count="2" x="642" y="490"[^>]*font-family="Arial, sans-serif"[^>]*font-size="355">1\/4<\/text>/u,
      ],
    ],
  },
  {
    role: "label",
    size: "2000",
    expected: [
      ["records.count", /<text x="32" y="140"[^>]*font-size="2000">4<\/text>/u],
    ],
  },
  {
    role: "data",
    size: "2000",
    expected: [
      ["axis.start", /<text x="280" y="170"[^>]*font-size="2000">0<\/text>/u],
      [
        "axis.end",
        /<text x="910" y="170"[^>]*font-size="2000" text-anchor="end">10<\/text>/u,
      ],
    ],
  },
] as const;

UNBOUNDED_NATIVE_CASES.forEach(({ role, size, expected }) => {
  test(`Classic Contact admits and paints unbounded native ${role} text`, () => {
    const request = { preset: "contact-window-overlap" } as const;
    const theme = VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId: "classic",
      patches: [
        {
          other: {
            video: { semantic: { text: { graphic: { [role]: { size } } } } },
          },
        },
      ],
    });
    const source = VideoThemeSnapshots.toSource({
      snapshot: theme,
      overrideIds: [request.preset],
    });
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(StockGraphic, { ...request, frame: 150 }),
      }),
    );
    expected.forEach(([, paint]) => {
      assert.match(markup, paint);
    });
    const report = getStockRequestTextFitReport({ request, theme });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    expected.forEach(([slotId]) => {
      assert.equal(
        report.layouts[`stock:contact-window-overlap::${slotId}`]?.slot.role
          .fontId,
        "arial",
      );
    });
  });
});
