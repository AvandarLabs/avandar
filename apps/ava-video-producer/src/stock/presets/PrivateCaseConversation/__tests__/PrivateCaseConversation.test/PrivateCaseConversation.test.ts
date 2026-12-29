import { getStockRequestTextFitReport } from "../../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../../../registry/stockContracts";
import {
  createGraphicTextPatch,
  drawStock,
} from "../../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { PrivateCaseConversationTestState } from "./PrivateCaseConversationTestState";
import type { VideoThemePatch } from "../../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../../contracts/StockContract.types";

const {
  render: _render,
  EXCLUDED_TEXT_FIELDS,
  visible: _visible,
  escape: _escape,
} = PrivateCaseConversationTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { privateCaseConversationContract as contract } from "../../PrivateCaseConversation.contract";
import {
  DEFAULT_INPUT,
  INVALID_INPUTS,
  fixtures,
} from "../../PrivateCaseConversation.fixtures";
import { inputSchema } from "../../PrivateCaseConversation.schema";
import { assertBothPartitionsCloseBehindPartition as _assertBothPartitionsCloseBehindPartition } from "./assertBothPartitionsCloseBehindPartition";

test("supporter exits before partition closure while both meeting seats remain", () => {
  const setup = _render({ frame: 20 });
  const exited = _render({ frame: 84 });
  const hold = _render({ frame: 150 });
  assert.match(setup, /data-person="s"[^>]*data-space="meeting"/);
  assert.match(exited, /data-person="s"[^>]*data-space="waiting"/);
  assert.match(exited, /data-partition="screen"[^>]*data-closed="false"/);
  assert.match(hold, /data-partition="screen"[^>]*data-closed="true"/);
  ["p", "w"].forEach((id) => {
    return assert.match(
      hold,
      new RegExp(`data-person="${id}"[^>]*data-space="meeting"`),
    );
  });
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  contract,
  invalidInputs: INVALID_INPUTS,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: ({ input, frame }) => {
    return _visible({ input: input, frame: frame }).map(_escape);
  },
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _visible,
});

test("both partitions close behind the fully exited supporter with either inset choice", () => {
  (["door", "screen"] as const).forEach((partition) => {
    return _assertBothPartitionsCloseBehindPartition(partition);
  });
});

const REVIEW_PRESET = "private-case-conversation";

function _getPaintFitProbe({
  request,
  themeId,
  patch,
}: Readonly<{
  request: StockRequest;
  themeId: string;
  patch: VideoThemePatch;
}>) {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
  const overrideIds = [request.preset];
  return {
    report: getStockRequestTextFitReport({ request, theme, overrideIds }),
    source: VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds }),
  };
}

test("a line height the supporter's name has no room for only draws its lines closer", () => {
  const input = structuredClone(stockContracts[REVIEW_PRESET].defaultInput);
  input.people[2].label = "W".repeat(24);
  const request = { preset: REVIEW_PRESET, schemaVersion: 1, input } as const;
  const patch = createGraphicTextPatch({ data: { lineHeight: 5 } });
  ["classic", "figtree-studio"].forEach((themeId) => {
    const { report, source } = _getPaintFitProbe({ request, themeId, patch });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const markup = drawStock(request, source, 150);
    // Whichever font sets it, the whole name stays inside the waiting room.
    const { texts } = getDrawnStockPaintFromMarkup(markup);
    const name = texts.find(({ label, left }) => {
      return label === "W".repeat(24) && left > 650;
    });
    assert.ok(name, themeId);
    assert.ok(name.lines.length > 1, themeId);
    assert.ok(name.right < 912 && name.bottom <= 530, themeId);
  });
});

test("a travel curve that overshoots never carries the supporter past the chair", () => {
  const input = structuredClone(stockContracts[REVIEW_PRESET].defaultInput);
  input.people[2].label = "A";
  const request = { preset: REVIEW_PRESET, schemaVersion: 1, input } as const;
  const { report, source } = _getPaintFitProbe({
    request,
    themeId: "figtree-studio",
    patch: {
      other: {
        video: {
          semantic: {
            motion: {
              easingProfile: "authored",
              travel: { easing: [0.25, 0, 0.75, 1.25] },
            },
          },
        },
      },
    },
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const positions = [44, 60, 70, 79, 82, 83, 150].map((frame) => {
    const markup = drawStock(request, source, frame);
    return Number(markup.match(/data-person-anchor="s" cx="([^"]*)"/u)?.[1]);
  });
  assert.deepEqual(
    positions,
    [...positions].sort((first, second) => {
      return first - second;
    }),
  );
  assert.ok(positions[4] < 780);
  assert.equal(positions[5], 780);
  assert.equal(positions[6], 780);
});
