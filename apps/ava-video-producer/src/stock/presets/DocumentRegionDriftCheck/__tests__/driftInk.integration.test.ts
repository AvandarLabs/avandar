import assert from "node:assert/strict";
import test from "node:test";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SAVED_PAGE_BOUNDS } from "../DocumentPageGeometry.constants";
import { DocumentRegionDriftCheck } from "../DocumentRegionDriftCheck";
import { inputSchema, type Input } from "../DocumentRegionDriftCheck.schema";
import { DRIFT_INPUTS, driftStage } from "./driftStage";

/** The contrast from which WCAG 2 calls a mark visible. */
const VISIBLE = 3;
const PAGE_BOTTOM = SAVED_PAGE_BOUNDS.y + SAVED_PAGE_BOUNDS.height;
/** Half of a thick line reaches this far over the edge it starts at. */
const EDGE = 1.5;
/** Dark cards with their own light words, on a white stage with dark words. */
const DARK_CARDS = "dark-cards-on-white";
const darkCardsStage = makePresetStage<Input>({
  presetId: "document-region-drift-check",
  Preset: DocumentRegionDriftCheck,
  inputSchema,
  themes: [
    makeClassicTheme({
      name: DARK_CARDS,
      semantic: {
        color: { ground: "#ffffff", surface: "#10202e", elevated: "#10202e" },
        text: { graphic: { data: { color: "#14202c" } } },
      },
    }),
  ],
});

type Look = Readonly<{
  mark: string;
  side: string;
  name: "tinyBox" | "tinyCorner";
  themeName: string;
}>;

/** The least contrast of a mark with everything it is painted over. */
function _getContrasts({
  mark,
  side,
  name,
  themeName,
}: Look): Record<"page" | "stage", number> {
  const stage = themeName === DARK_CARDS ? darkCardsStage : driftStage;
  const { ground, surface } = stage.getTheme(themeName).semantic.color;
  // A page that lets the stage through is nearly the stage's color.
  const page = surface.length === "#ffffff".length ? surface : ground;
  const lines = getPaintedInkFromMarkup(
    stage.draw({ frame: 102, input: DRIFT_INPUTS[name], themeName }),
  ).filter(({ data, opacity }) => {
    // The key is a faint wash inside an edge, and the edge has to be seen.
    return data[mark] === side && opacity >= 0.9;
  });
  const [pageContrast, stageContrast] = [
    {
      behind: page,
      parts: lines.filter(({ top }) => {
        return top < PAGE_BOTTOM - EDGE;
      }),
    },
    {
      behind: ground,
      parts: lines.filter(({ bottom }) => {
        return bottom > PAGE_BOTTOM + EDGE;
      }),
    },
  ].map(({ behind, parts }) => {
    return Math.min(
      ...parts.map(({ color, opacity }) => {
        return getPaintedContrast({ fill: color, opacity, ground: behind });
      }),
    );
  });
  return { page: pageContrast, stage: stageContrast };
}

test("the key and the line to it stand out from what is behind them", () => {
  const faint = [...INK_THEMES, DARK_CARDS].flatMap((themeName) => {
    return (["tinyBox", "tinyCorner"] as const).flatMap((name) => {
      return ["data-region-key", "data-region-leader"].flatMap((mark) => {
        return ["saved", "current"].flatMap((side) => {
          const look = { mark, side, name, themeName };
          const { page, stage } = _getContrasts(look);
          const where = `${name} ${themeName} ${mark} ${side}`;
          assert.ok(Number.isFinite(stage), `${where} is painted`);
          return [
            ...(page < VISIBLE ? [`${where} on its page: ${page}`] : []),
            ...(stage < VISIBLE ? [`${where} on the stage: ${stage}`] : []),
          ];
        });
      });
    });
  });
  assert.deepEqual(faint, []);
});
