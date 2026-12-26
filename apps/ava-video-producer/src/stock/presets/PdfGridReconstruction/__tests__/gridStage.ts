import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { PdfGridReconstruction } from "../PdfGridReconstruction";
import { DEFAULT_INPUT, fixtures } from "../PdfGridReconstruction.fixtures";
import { inputSchema, type Input } from "../PdfGridReconstruction.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const gridStage = makeMarkedStage<Input>({
  presetId: "pdf-grid-reconstruction",
  Preset: PdfGridReconstruction,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["3xs", "xs", "xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const DENSE = _getFixture("dense");
/** Four columns and rows in letters that every font of a theme has. */
const FULL: Input = {
  ...DEFAULT_INPUT,
  grid: {
    columnLabels: ["Collection site", "Items", "Received in week", "Items"],
    rows: [
      ["West depot", "120 crates large", "", "same"],
      ["same", "", " same ", "same"],
      ["North-east depot", "8", "week 12", "same"],
      ["same", "same", "same", "WWWWWWWWWWWWWWWWWW"],
    ],
  },
  evidenceLabel: "The page shows where each column ends",
};

/** Inputs by the evidence on the page and the size of its grid. */
export const GRID_INPUTS = {
  /** Two columns and two rows between lines. */
  default: DEFAULT_INPUT,
  /** Four empty cells. */
  minimum: _getFixture("minimum"),
  /** The widest words, repeated and empty cells, and no lines. */
  dense: DENSE,
  /** Tag corners, and no lines to the table. */
  changed: _getFixture("changed"),
  whitespace: {
    ...DEFAULT_INPUT,
    signal: "whitespace",
    evidenceLabel: "Whitespace separates the cells",
  },
  denseRuled: { ...DENSE, signal: "ruling-lines" },
  denseTagged: { ...DENSE, signal: "tagged-cells" },
  full: FULL,
  fullTagged: { ...FULL, signal: "tagged-cells" },
  fullWhitespace: { ...FULL, signal: "whitespace" },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const GRID_NAMES = Object.keys(GRID_INPUTS) as Array<
  keyof typeof GRID_INPUTS
>;

/** The page ends left of here and the table begins right of it. */
export const TABLE_SIDE = 480;

/** A text on one frame: how solid it is and where its letters are. */
export type SeenText = Box & { label: string; opacity: number };

/** Every text of a frame with letters in it. */
export function getTexts(shot: Readonly<Shot<Input>>): SeenText[] {
  return getDrawnStockPaintFromMarkup(gridStage.drawShot(shot)).texts.map(
    (drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1 } = drawn.lines[0] ?? {};
      return { left, top, right, bottom, opacity, label: drawn.label };
    },
  );
}

/** The texts right of the page, below the headings of the picture. */
export function getTableTexts(shot: Readonly<Shot<Input>>): SeenText[] {
  return getTexts(shot).filter(({ left, top }) => {
    return left > TABLE_SIDE && top > 190;
  });
}

/** The frame a row of the table is there on. */
export function getRowFrame(rowIndex: number): number {
  return 107 + 9 * rowIndex;
}
