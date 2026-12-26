import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import {
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT } from "../SpecimenAliquotBalance.fixtures";

const THEME: VideoThemeSnapshot = {
  themeId: "figtree-studio",
  documents: [],
  patches: [
    {
      other: {
        video: {
          semantic: {
            motion: { travel: { easing: [0.3, 2, 0.6, 2] } },
          },
        },
      },
    },
  ],
};
const REQUEST = {
  preset: "specimen-aliquot-balance",
  input: DEFAULT_INPUT,
} as const;
const POSES = [
  { frame: 48, aliquot: "1.7", transferred: "1.7", remainder: "4.3" },
  { frame: 58, aliquot: "2.0", transferred: "2.0", remainder: "4.0" },
  { frame: 66, aliquot: "2.0", transferred: "3.4", remainder: "2.6" },
] as const;

test("published preflight fits volume states painted between sampled frames", () => {
  const fit = getStockRequestTextFitReport({ request: REQUEST, theme: THEME });
  assert.equal(fit.ok, true, JSON.stringify(fit.issues));
  const witnesses = new Map<string, Set<string>>();
  getRenderedTextFitReport({
    request: REQUEST,
    theme: THEME,
    frames: [0],
    onSlot: ({ slotId, envelopeTexts }) => {
      const values = witnesses.get(slotId) ?? new Set<string>();
      envelopeTexts?.forEach((text) => {
        values.add(text);
      });
      witnesses.set(slotId, values);
    },
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: THEME,
    overrideIds: [],
  });
  POSES.forEach(({ frame, aliquot, transferred, remainder }) => {
    const markup = drawStock(REQUEST, source, frame);
    const expected = {
      "volume.aliquots.0": aliquot,
      "volume.parent": remainder,
      "ledger.transferred": transferred,
      "ledger.remainder": remainder,
    };
    Object.entries(expected).forEach(([slot, text]) => {
      assert.ok(
        witnesses.get(slot)?.has(text),
        `Frame ${frame}, ${slot}: ${text}`,
      );
      assert.match(
        markup,
        new RegExp(`data-text-slot="${slot}"[^>]*aria-label="${text}"`),
      );
    });
  });
});
