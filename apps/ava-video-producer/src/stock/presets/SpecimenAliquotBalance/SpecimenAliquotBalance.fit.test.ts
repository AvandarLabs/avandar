import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import {
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT } from "./SpecimenAliquotBalance.fixtures";

const THEME: VideoThemeSnapshot = {
  themeId: "figtree-studio",
  documents: [],
  patches: [
    {
      other: {
        video: {
          semantic: {
            motion: { entrance: { easing: [0.3, 2, 0.6, 2] } },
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
  { frame: 48, aliquot: "3.3", transferred: "3.3", remainder: "2.7" },
  { frame: 52, aliquot: "3.2", transferred: "5.9", remainder: "0.1" },
  { frame: 58, aliquot: "2.4", transferred: "7.1", remainder: "-1.1" },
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
