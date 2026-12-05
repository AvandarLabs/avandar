import { QualifyApparentConflictTestState } from "./QualifyApparentConflictTestState";

const { render: _render } = QualifyApparentConflictTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ContextQuestion } from "../../ContextQuestion";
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

test("the curated decorative question mark fades out and stays hidden from assistive technology", () => {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: ["qualify-apparent-conflict"],
  });
  [48, 150].forEach((frame, index) => {
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(ContextQuestion, {
          frame,
          input: DEFAULT_INPUT,
          accent: "#aabbcc",
          id: "question-mark",
        }),
      }),
    );
    const mark = markup.match(
      /<g[^>]*aria-hidden="true"[^>]*><text[^>]*data-text-slot="mark"/u,
    )?.[0];
    assert.ok(mark);
    assert.ok(mark.includes(`opacity="${1 - index}"`));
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
  assert.match(
    SvgAttributes.fromMarker({ markup: held, marker: "context-divider" }),
    /y1="130"[^>]*y2="410"/,
  );
  assert.match(
    SvgAttributes.fromMarker({
      markup: _render({
        frame: 150,
        input: { ...DEFAULT_INPUT, showCentralDivider: false },
      }),
      marker: "context-divider",
    }),
    /opacity="0"/,
  );
  assert.match(
    SvgAttributes.fromMarker({ markup: held, marker: "joining-brace" }),
    /opacity="1"/,
  );
  assert.notEqual(early, held);
});
