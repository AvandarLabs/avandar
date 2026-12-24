import { prop } from "@avandar/utils";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { Input } from "./SpecimenAliquotBalance.schema";

/** Where the parts of `SpecimenAliquotBalance` stand for one input. */
export type AliquotLayout = {
  /** The center of each tube, the parent first. */
  tubeXs: number[];
  /** Where the room under the tube labels ends. */
  labelBottom: number;
  idY: number;
  idBottom: number;
  equationY: number;
  ledger: { valueX: number; labelX: number; y: number; pitch: number };
};

/** The type column of a label, without its words and its place. */
type Column = Pick<LabelRoom, "fontSize" | "width" | "maxLines">;

/** Columns shared by the painters of the labels and by the row heights. */
export const ALIQUOT_COLUMNS = {
  label: { fontSize: 14, width: 110, maxLines: 5 },
  id: { fontSize: 12, width: 110, maxLines: 3 },
  ledger: { fontSize: 12, width: 175, maxLines: 5 },
} as const satisfies Record<string, Column>;

/** The first baseline of the tube labels. */
export const LABEL_Y = 345;

const PARENT_X = 144;
const LAST_TUBE_X = 620;
const WIDEST_PITCH = 200;
const LINE_HEIGHT = 1.3;
const LEDGER = { top: 160, bottom: 580, leastPitch: 40, gap: 14 };
/** From the last tube to the end of the figures, and on to their labels. */
const LEDGER_GAPS = { value: 126, label: 11 };

/** How many lines the longest of these labels takes in its column. */
function _getMostLines({
  texts,
  column,
  role: { letterSpacing: _letterSpacing, ...role },
}: Readonly<{
  texts: readonly string[];
  column: Column;
  role: ResolvedTypeStyle;
}>): number {
  const counts = texts.map((text) => {
    // `LabelInRoom` closes up letters and lines that a theme sets apart, so
    // the plain text tells how much room a label can always do with.
    const slot = getRoomyLabelSlot({
      ...column,
      text,
      x: 0,
      y: LABEL_Y,
      bottom: LEDGER.bottom,
      role: { ...role, lineHeight: LINE_HEIGHT },
      item: "specimen-aliquot-balance",
      fit: { slotId: "lines", fieldPath: [] },
    });
    const measured = getTextFitInsideOwnBounds(slot);
    return measured.ok
      ? getLetterReachFromLayout(measured.value).numLines
      : column.maxLines;
  });
  return Math.max(1, ...counts);
}

function _getLedger({
  numLines,
  lastTubeX,
}: Readonly<{
  numLines: number;
  lastTubeX: number;
}>): AliquotLayout["ledger"] {
  const { fontSize } = ALIQUOT_COLUMNS.ledger;
  const textHeight = (numLines - 1) * fontSize * LINE_HEIGHT;
  const pitch = Math.max(LEDGER.leastPitch, textHeight + fontSize + LEDGER.gap);
  const valueX = lastTubeX + LEDGER_GAPS.value;
  return {
    valueX,
    labelX: valueX + LEDGER_GAPS.label,
    y: Math.min(LEDGER.top, LEDGER.bottom - fontSize - textHeight - 4 * pitch),
    pitch,
  };
}

/**
 * Spreads the tubes so that the ledger always stands beside the last one, and
 * stacks the rows under them as close as the authored labels allow. Read by
 * `SpecimenAliquotBalance`, which hands it to the tubes, the ledger and the
 * equation, so all three share the same tube centers.
 */
export function useAliquotLayout(input: Input): AliquotLayout {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const tubes = [input.parent, ...input.aliquots];
  const pitch = Math.min(
    WIDEST_PITCH,
    (LAST_TUBE_X - PARENT_X) / input.aliquots.length,
  );
  const tubeXs = tubes.map((_tube, index) => {
    return PARENT_X + index * pitch;
  });
  const { label, id, ledger } = ALIQUOT_COLUMNS;
  const labelLines = _getMostLines({
    role,
    column: label,
    texts: tubes.map(prop("label")),
  });
  const idLines = _getMostLines({
    role,
    column: id,
    texts: tubes.map(prop("id")),
  });
  const ledgerLines = _getMostLines({
    role,
    column: ledger,
    texts: Object.values(input.copy),
  });
  const lastLabelY = LABEL_Y + (labelLines - 1) * label.fontSize * LINE_HEIGHT;
  const idY = lastLabelY + 24;
  const lastIdY = input.showLineage
    ? idY + (idLines - 1) * id.fontSize * LINE_HEIGHT
    : lastLabelY;
  return {
    tubeXs,
    labelBottom: idY - 15,
    idY,
    idBottom: lastIdY + 9,
    equationY: lastIdY + 40,
    ledger: _getLedger({
      numLines: ledgerLines,
      lastTubeX: tubeXs[tubeXs.length - 1],
    }),
  };
}
