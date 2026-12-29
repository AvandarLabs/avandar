import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";

function _getTheme({
  themeId,
  semantic,
}: Readonly<{ themeId: string; semantic: VideoThemePatch }>): ReturnType<
  typeof VideoThemeSnapshots.fromLibrary
> {
  const patch: VideoThemePatch = { other: { video: { semantic } } };
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
}
const PRESET = "referral-return-acknowledgement";
const CONTRACT = stockContracts[PRESET];

test("Referral Return measures a brief open acknowledgement under its authored field", () => {
  const input = {
    ...CONTRACT.defaultInput,
    referrals: [
      { id: "pending", personLabel: "P", attended: false, acknowledged: false },
      { id: "transient", personLabel: "R", attended: true, acknowledged: true },
    ],
    services: { referring: "A", receiving: "B" },
    sceneLabel: "S",
    copy: {
      ...CONTRACT.defaultInput.copy,
      waiting: "W",
      attendedOpen: "W".repeat(42),
      closed: "C",
    },
    showLedger: false,
  };
  const request = { preset: PRESET, input } as const;
  const theme = _getTheme({
    themeId: "figtree-studio",
    semantic: {
      motion: { tempo: 0.8, stagger: { list: 13 } },
      text: { graphic: { data: { letterSpacing: 1 } } },
    },
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, fieldPath, reason }) => {
      return (
        slotId === "referrals.1.stateCaption.attendedOpen" &&
        fieldPath.join(".") === "input.copy.attendedOpen" &&
        reason === "line-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [PRESET],
  });
  assert.throws(() => {
    return drawStock(request, source, 104);
  }, /referrals\.1\.stateCaption\.attendedOpen.*field copy\.attendedOpen/u);
});

test("two waiting referral lanes report distinct slots for the shared copy", () => {
  const input = {
    ...CONTRACT.defaultInput,
    showLedger: false,
    referrals: [
      { id: "first", personLabel: "A", attended: false, acknowledged: false },
      { id: "second", personLabel: "B", attended: false, acknowledged: false },
    ],
  };
  const request = { preset: PRESET, input } as const;
  const theme = _getTheme({ themeId: "figtree-studio", semantic: {} });
  const report = getStockRequestTextFitReport({ request, theme });
  const first =
    report.layouts[`stock:${PRESET}::referrals.0.stateCaption.waiting`]?.slot;
  const second =
    report.layouts[`stock:${PRESET}::referrals.1.stateCaption.waiting`]?.slot;
  assert.deepEqual(first?.fieldPath, ["copy", "waiting"]);
  assert.deepEqual(second?.fieldPath, ["copy", "waiting"]);
  assert.notEqual(first?.y, second?.y);
});
