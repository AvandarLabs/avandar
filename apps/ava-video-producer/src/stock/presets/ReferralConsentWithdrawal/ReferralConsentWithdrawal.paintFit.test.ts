import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import { propEq } from "@avandar/utils";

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
const PRESET = "referral-consent-withdrawal";
const CONTRACT = stockContracts[PRESET];

test("Consent Withdrawal preflights its moving withdrawn caption", () => {
  const minimum = CONTRACT.fixtures.find(propEq("id", "minimum"))!;
  const input = {
    ...minimum.input,
    labels: { ...minimum.input.labels, withdrawn: "W".repeat(30) },
  };
  const request = { preset: PRESET, input } as const;
  const theme = _getTheme({
    themeId: "figtree-studio",
    semantic: {
      motion: { whip: 76, entrance: { easing: [0, 0, 1, 1] } },
      text: { graphic: { data: { letterSpacing: 0.2, lineHeight: 3.5 } } },
    },
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, fieldPath, reason }) => {
      return (
        slotId === "plannedContacts.0.status.withdrawn" &&
        fieldPath.join(".") === "input.labels.withdrawn" &&
        reason === "height-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [PRESET],
  });
  assert.throws(() => {
    return drawStock(request, source, 75);
  }, /plannedContacts\.0\.status\.withdrawn.*field labels\.withdrawn/u);
});

test("rounded receipt edges constrain curated paint and retain Classic admission", () => {
  const request = { preset: PRESET, input: CONTRACT.defaultInput } as const;
  const classic = _getTheme({
    themeId: "classic",
    semantic: { corner: { chip: "300px" } },
  });
  const curated = _getTheme({
    themeId: "figtree-studio",
    semantic: { corner: { chip: "300px" } },
  });
  const classicSource = VideoThemeSnapshots.toSource({
    snapshot: classic,
    overrideIds: [PRESET],
  });
  const curatedSource = VideoThemeSnapshots.toSource({
    snapshot: curated,
    overrideIds: [PRESET],
  });
  assert.equal(
    getStockRequestTextFitReport({ request, theme: classic }).ok,
    true,
  );
  assert.match(
    drawStock(request, classicSource, 150),
    /aria-label="Demo housing team"/u,
  );
  const report = getStockRequestTextFitReport({ request, theme: curated });
  assert.ok(
    report.issues.some(({ slotId, fieldPath }) => {
      return (
        slotId === "priorRecords.0.recipient" &&
        fieldPath.join(".") === "input.priorRecords.0.recipient"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return drawStock(request, curatedSource, 150);
  }, /priorRecords\.0\.recipient/u);
});
