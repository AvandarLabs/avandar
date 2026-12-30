import { QualifyApparentConflictTestState } from "./QualifyApparentConflictTestState";

const { render: _render } = QualifyApparentConflictTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { getStockRequestTextFitReport } from "../../../../../showcase/textFit/getStockRequestTextFitReport";
import { StockGraphic } from "../../../../../stock/StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../../../../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { qualifyApparentConflictContract as contract } from "../../QualifyApparentConflict.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../QualifyApparentConflict.fixtures";
import { inputSchema } from "../../QualifyApparentConflict.schema";
import { assertOriginalClaimsSurviveUnderHeld as _assertOriginalClaimsSurviveUnderHeld } from "./assertOriginalClaimsSurviveUnderHeld";

registerStockPresetAssertions({
  contract,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  render: _render,
  excludedTextFields: ["id", "contextPlacement"],
});

function _getMarkEffects(element: Element | null): {
  opacity: number;
  isHidden: boolean;
} {
  if (!element) {
    return { opacity: 1, isHidden: false };
  }
  const parent = _getMarkEffects(element.parentElement);
  return {
    opacity: parent.opacity * Number(element.getAttribute("opacity") ?? 1),
    isHidden: parent.isHidden || element.getAttribute("aria-hidden") === "true",
  };
}

test("the curated decorative question mark fades out and stays hidden from assistive technology", () => {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: ["qualify-apparent-conflict"],
  });
  [48, 108, 150].forEach((frame) => {
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(StockGraphic, {
          preset: "qualify-apparent-conflict",
          frame,
          input: DEFAULT_INPUT,
        }),
      }),
    );
    const mark = JSDOM.fragment(markup).querySelector(
      'text[data-text-slot="mark"]',
    );
    assert.ok(mark);
    const { opacity, isHidden } = _getMarkEffects(mark);
    assert.equal(isHidden, true);
    assert.equal(opacity, frame === 48 ? 1 : 0);
  });
});

test("original claims survive under their authored contexts before the qualifier resolves", () => {
  const early = _render({ frame: 48 });
  const split = _render({ frame: 90 });
  const held = _render({ frame: 150 });
  DEFAULT_INPUT.statements.forEach(({ id, claim, context }) => {
    assert.ok(held.includes(`data-statement="${id}"`));
    assert.ok(held.includes(`aria-label="${claim}"`));
    assert.ok(held.includes(`aria-label="${context}"`));
  });
  assert.match(
    SvgAttributes.fromMarker({ markup: early, marker: "qualifier" }),
    /opacity="0"/,
  );
  assert.match(
    SvgAttributes.fromMarker({ markup: split, marker: "qualifier" }),
    /opacity="0"/,
  );
  assert.match(
    SvgAttributes.fromMarker({ markup: held, marker: "qualifier" }),
    /opacity="1"/,
  );
  _assertOriginalClaimsSurviveUnderHeld(held);
  assert.doesNotMatch(split, /data-context-divider/);
  // The divider is as high as the panels it stands between.
  const [, top, height] = held.match(
    /data-statement-panel="draft"[^>]*><rect [^>]*?\by="([^"]+)"[^>]* height="([^"]+)"/,
  )!;
  const [, y1, y2] = held.match(
    /data-context-divider="true"><line [^>]*y1="([^"]+)"[^>]*y2="([^"]+)"/,
  )!;
  assert.equal(y1, top);
  assert.equal(Number(y2), Number(top) + Number(height));
  assert.doesNotMatch(
    _render({
      frame: 150,
      input: { ...DEFAULT_INPUT, showCentralDivider: false },
    }),
    /data-context-divider/,
  );
  assert.match(
    SvgAttributes.fromMarker({ markup: held, marker: "joining-brace" }),
    /opacity="1"/,
  );
  assert.notEqual(early, held);
});

test("a qualifier beyond the canvas fails preflight and drawing", () => {
  const request = {
    preset: "qualify-apparent-conflict",
    input: { ...DEFAULT_INPUT, qualifier: "W".repeat(64) },
  } as const;
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  const outerSource = getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    data: { lineHeight: 6 },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [150],
  });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "qualifier" && reason === "height-overflow";
    }),
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: outerSource,
        element: "none",
        children: createElement(StockGraphic, { ...request, frame: 150 }),
      }),
    );
  }, /qualifier.*height-overflow/u);
});

test("Classic Qualify admits and paints the unbounded decorative mark", () => {
  const request = { preset: "qualify-apparent-conflict" } as const;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: { text: { graphic: { mark: { size: "2000" } } } },
          },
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
      children: createElement(StockGraphic, { ...request, frame: 48 }),
    }),
  );
  assert.match(
    markup,
    /<text x="480" y="270"[^>]*font-size="2000"[^>]*opacity="1" aria-hidden="true">\?<\/text>/u,
  );
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});
