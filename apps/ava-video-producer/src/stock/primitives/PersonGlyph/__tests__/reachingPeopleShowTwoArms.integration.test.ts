import assert from "node:assert/strict";
import test from "node:test";
import { propGt } from "@avandar/utils";
import { stockContracts } from "../../../registry/stockContracts";
import {
  drawStock,
  getPresetSourceFromThemeId,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getArmCounts, getPeopleFromMarkup } from "./getPeopleFromMarkup";
import type {
  StockPresetId,
  StockRequest,
} from "../../../contracts/StockContract.types";

/** The presets that paint an arm of their own from a glyph's shoulder. */
const REACHING_PRESETS: StockPresetId[] = [
  "carbon-storage-accounting",
  "chosen-service-access",
  "community-coordination-table",
  "component-material-return",
  "expertise-role-exchange",
  "fraction-material-translation",
  "grievance-remedy-retest",
  "household-market-choice",
  "interpreted-case-dialogue",
  "peer-contribution-recognition",
  "pooled-donor-allocation",
  "portable-work-transfer",
  "protected-work-boundary",
  "public-works-measurement-check",
  "recipient-confirmed-handover",
  "recurring-leak-prevention",
  "referral-consent-withdrawal",
  "resident-budget-ballots",
  "retail-shelf-replenishment",
  "returning-learner-worktable",
  "saved-seed-season-return",
  "school-cost-satchel",
  "school-transition-rehearsal",
  "serviceable-panel-swap",
  "shared-jig-preparation",
  "shared-reading-circles",
  "shared-workshop-booking",
  "support-request-response",
  "teacher-learning-cover",
];

/** Every frame of the default input, and every third one of the others. */
const FRAME_STEPS = { default: 1, other: 3 };

type PersonOnFrame = ReturnType<typeof getArmCounts> & {
  place: string;
  addedArms: number;
};

/** Everyone a preset paints, on the frames that are counted. */
function _getPeopleFromPreset(presetId: StockPresetId): PersonOnFrame[] {
  const { fixtures, loopFrames } = stockContracts[presetId];
  const source = getPresetSourceFromThemeId({ themeId: "classic", presetId });
  return fixtures.flatMap(({ id, input }) => {
    const step = id === "default" ? FRAME_STEPS.default : FRAME_STEPS.other;
    const request = { preset: presetId, schemaVersion: 1, input };
    return Array.from({ length: Math.ceil(loopFrames / step) }, (_, index) => {
      return index * step;
    }).flatMap((frame) => {
      const markup = drawStock(request as StockRequest, source, frame);
      return getPeopleFromMarkup(markup).map((person, index) => {
        return {
          place: `${id} f${frame} #${index}`,
          addedArms: person.addedArms.length,
          ...getArmCounts(person),
        };
      });
    });
  });
}

REACHING_PRESETS.forEach((presetId) => {
  test(`everyone in ${presetId} shows two arms, reaching or not`, () => {
    const people = _getPeopleFromPreset(presetId);
    assert.ok(
      people.some(propGt("addedArms", 0)),
      "somebody reaches with an arm that the preset paints",
    );
    assert.deepEqual(
      people.filter(({ clear, apart }) => {
        return clear !== 2 || apart !== 2;
      }),
      [],
    );
  });
});
