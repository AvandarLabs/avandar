import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import {
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { defaultInput } from "./StratifiedSpatialSample.fixtures";

const theme: VideoThemeSnapshot = {
  themeId: "figtree-studio",
  documents: [],
  patches: [
    {
      other: {
        video: {
          semantic: {
            motion: { entrance: { easing: [0.3, 1.92, 0.6, 1.92] } },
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
      { ...defaultInput.sites[0], id: "f", label: "Site F", x: 35, y: 35 },
    ],
  },
};

test("preflight rejects an eligible count that overflows between sampled frames", () => {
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
  [120, 124, 125, 127, 130].forEach((frame) => {
    assert.throws(() => {
      return drawStock(request, source, frame);
    }, /counts\.eligible: word-overflow \(field sites\)/);
  });
});
