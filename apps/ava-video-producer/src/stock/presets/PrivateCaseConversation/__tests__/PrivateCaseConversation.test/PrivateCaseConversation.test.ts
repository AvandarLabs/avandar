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

test("paint-measured Classic admits the supporter's authored wrap beyond the room", () => {
  const input = structuredClone(stockContracts[REVIEW_PRESET].defaultInput);
  input.people[2].label = "W".repeat(24);
  const request = { preset: REVIEW_PRESET, schemaVersion: 1, input } as const;
  const patch = createGraphicTextPatch({ data: { lineHeight: 5 } });
  const { report, source } = _getPaintFitProbe({
    request,
    themeId: "classic",
    patch,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = drawStock(request, source, 150);
  assert.match(markup, /<text\b[^>]*aria-label="W{24}"[^>]*y="483"/u);
  assert.match(markup, /<tspan x="675" dy="70">W+/u);
  const curated = _getPaintFitProbe({
    request,
    themeId: "figtree-studio",
    patch,
  });
  assert.ok(
    curated.report.issues.some((issue) => {
      return (
        issue.slotId === "people.2.label" &&
        issue.reason === "height-overflow" &&
        issue.fieldPath.join(".") === "input.people.2.label"
      );
    }),
    JSON.stringify(curated.report.issues),
  );
  assert.throws(() => {
    return drawStock(request, curated.source, 150);
  }, /people\.2\.label.*overflow/u);
});

test("paint-measured supporter overshoot stays on the painted transit path", () => {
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
  const markup = drawStock(request, source, 79);
  assert.match(markup, /data-person-anchor="[^"]+" cx="789\.76/u);
});
