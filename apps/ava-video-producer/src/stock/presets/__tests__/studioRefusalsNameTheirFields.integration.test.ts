/**
 * Built-in examples that the Studio themes refuse on purpose, because the
 * shape holding the text encodes data, is packed into a grid, or the input
 * is not a geometry limit. Each stays refused and names its input fields,
 * so a later change cannot start drawing it outside its box.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../../registry/stockContracts";
import { getRefusedFieldsFromRequest } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";

type KeptRefusal = {
  preset: StockPresetId;
  exampleId: string;
  themeIds: readonly string[];
  slotIds: readonly string[];
  fieldPaths: readonly string[];
};

const BOTH_STUDIO_THEMES = ["figtree-studio", "inter-studio"] as const;
const KEPT_REFUSALS: readonly KeptRefusal[] = [
  {
    preset: "proportional-symbol-area",
    exampleId: "minimum",
    themeIds: ["inter-studio"],
    slotIds: ["sites.0.number"],
    fieldPaths: ["input.sites.0"],
  },
  {
    preset: "catchment-union-gaps",
    exampleId: "dense",
    themeIds: BOTH_STUDIO_THEMES,
    slotIds: ["households.11.index", "households.9.index"],
    fieldPaths: ["input.households.11", "input.households.9"],
  },
  {
    preset: "spatial-grid-binning",
    exampleId: "dense",
    themeIds: BOTH_STUDIO_THEMES,
    slotIds: ["points.10.token", "points.11.token", "points.9.token"],
    fieldPaths: ["input.points.10", "input.points.11", "input.points.9"],
  },
  {
    preset: "pipeline-step-splice",
    exampleId: "whitespace",
    themeIds: BOTH_STUDIO_THEMES,
    slotIds: ["preview.inputValue", "preview.outputValue"],
    fieldPaths: ["input.preview.inputValue", "input.preview.outputValue"],
  },
];

KEPT_REFUSALS.forEach((refusal) => {
  refusal.themeIds.forEach((themeId) => {
    test(`${refusal.preset} ${refusal.exampleId} stays refused under ${themeId}, naming its fields`, () => {
      const examples: ReadonlyArray<{ id: string; input: unknown }> =
        stockContracts[refusal.preset].fixtures;
      const example = examples.find(propEq("id", refusal.exampleId));
      assert.ok(example, refusal.exampleId);
      const refused = getRefusedFieldsFromRequest({
        request: {
          preset: refusal.preset,
          schemaVersion: 1,
          input: example.input,
        } as StockRequest,
        themeId,
      });
      assert.deepEqual(refused.slotIds, refusal.slotIds);
      assert.deepEqual(refused.fieldPaths, refusal.fieldPaths);
    });
  });
});
