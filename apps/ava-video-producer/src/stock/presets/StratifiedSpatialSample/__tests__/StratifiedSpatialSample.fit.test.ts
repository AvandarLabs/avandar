import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import {
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { defaultInput } from "../StratifiedSpatialSample.fixtures";

const theme: VideoThemeSnapshot = {
  themeId: "figtree-studio",
  documents: [],
  patches: [
    {
      other: {
        video: {
          semantic: {
            text: {
              graphic: { question: { size: "250px", letterSpacing: 2 } },
            },
          },
        },
      },
    },
  ],
};
const request = {
  preset: "stratified-spatial-sample" as const,
  input: {
    ...defaultInput,
    sites: [
      ...defaultInput.sites,
      ...["f", "g", "h", "i", "j"].map((id, index) => {
        return { ...defaultInput.sites[0], id, x: 35, y: 35 + index };
      }),
    ],
  },
};

test("preflight rejects an eligible count that overflows", () => {
  const fit = getStockRequestTextFitReport({ request, theme });
  assert.equal(fit.ok, false);
  assert.ok(
    fit.issues.some(({ slotId, fieldPath, reason }) => {
      return (
        slotId === "counts.eligible" &&
        fieldPath.join(".") === "input.sites" &&
        reason === "word-overflow"
      );
    }),
    JSON.stringify(fit.issues),
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  [104, 120, 150].forEach((frame) => {
    assert.throws(() => {
      return drawStock(request, source, frame);
    }, /counts\.eligible: word-overflow \(field sites\)/);
  });
});
