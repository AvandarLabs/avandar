import { prop } from "@avandar/utils";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ALIQUOT_COLUMNS,
  useAliquotTypes,
  type AliquotColumn,
} from "./useAliquotTypes";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SpecimenAliquotBalance.schema";

/** The first baseline of a label, its size, and where its room ends. */
type LabelPlace = { y: number; fontSize: FitTextSize; bottom: number };

/** Where the parts of `SpecimenAliquotBalance` stand for one input. */
export type AliquotLayout = {
  /** The center of each tube, the parent first. */
  tubeXs: number[];
  volume: Omit<LabelPlace, "bottom">;
  label: LabelPlace;
  id: LabelPlace;
  equation: LabelPlace;
  ledger: {
    valueX: number;
    labelX: number;
    y: number;
    pitch: number;
    /** From the first baseline of a label to the end of its room. */
    labelDepth: number;
    fontSize: FitTextSize;
    valueSize: FitTextSize;
  };
};

const VOLUME_Y = 310;
const LABEL_Y = 345;
const PARENT_X = 144;
const LAST_TUBE_X = 620;
const WIDEST_PITCH = 200;
const LINE_HEIGHT = 1.3;
const LEDGER = { top: 160, bottom: 580, leastPitch: 40, gap: 9.4 };
/** From the last tube to the end of the figures, and on to their labels. */
const LEDGER_GAPS = { value: 126, label: 11 };
/** How far letters reach above and below their baseline, in type sizes. */
const REACH = { above: 0.78, below: 0.25 };
/** How far below its first baseline the longest of these labels ends. */
function _getDepth({
  texts,
  column,
  role,
  fontSize,
}: Readonly<{
  texts: readonly string[];
  column: AliquotColumn;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): number {
  const bottom = LABEL_Y + column.maxLines * fontSize * LINE_HEIGHT;
  const counts = texts.map((text) => {
    const slot = getRoomyLabelSlot({
      ...column,
      text,
      fontSize,
      bottom,
      x: 0,
      y: LABEL_Y,
      role: { ...role, lineHeight: LINE_HEIGHT },
      item: "specimen-aliquot-balance",
      fit: { slotId: "lines", fieldPath: [] },
    });
    const measured = getTextFitInsideOwnBounds(
      getSlotWithRoomForSpacing({ slot, bottom }),
    );
    return measured.ok
      ? getLetterReachFromLayout(measured.value).numLines
      : column.maxLines;
  });
  return (Math.max(1, ...counts) - 1) * fontSize * LINE_HEIGHT;
}

function _getLedger({
  textDepth,
  lastTubeX,
  label,
  value,
}: Readonly<{
  textDepth: number;
  lastTubeX: number;
  label: RoomyType;
  value: RoomyType;
}>): AliquotLayout["ledger"] {
  const above = REACH.above * Math.max(label.fontSize, value.fontSize);
  const depth = textDepth + REACH.below * label.fontSize;
  const pitch = Math.max(LEDGER.leastPitch, depth + above + LEDGER.gap);
  const valueX = lastTubeX + LEDGER_GAPS.value;
  return {
    valueX,
    pitch,
    labelX: valueX + LEDGER_GAPS.label,
    y: Math.min(
      LEDGER.top + Math.max(label.drop, value.drop),
      LEDGER.bottom - depth - 4 * pitch,
    ),
    labelDepth: pitch - above - 3,
    fontSize: label.fontSize,
    valueSize: value.fontSize,
  };
}

/** Stacks the rows under the tubes as close as their labels allow. */
function _getRows({
  types,
  labelDepth,
  idDepth,
}: Readonly<{
  types: ReturnType<typeof useAliquotTypes>;
  labelDepth: number;
  /** Nothing when the identifiers do not show. */
  idDepth: number | undefined;
}>): Pick<AliquotLayout, "volume" | "label" | "id" | "equation"> {
  const { volume, label, id, equation } = types;
  const labelY = LABEL_Y + label.drop;
  const labelBottom =
    labelY + labelDepth + 9 + REACH.below * (label.fontSize - 14);
  const idY = labelBottom + 15 + id.drop;
  const idBottom =
    idDepth === undefined
      ? labelBottom
      : idY + idDepth + 9 + REACH.below * (id.fontSize - 12);
  const equationY = idBottom + 31 + equation.drop;
  return {
    volume: { y: VOLUME_Y + volume.drop, fontSize: volume.fontSize },
    label: { y: labelY, fontSize: label.fontSize, bottom: labelBottom },
    id: { y: idY, fontSize: id.fontSize, bottom: idBottom },
    equation: {
      y: equationY,
      fontSize: equation.fontSize,
      // Its line ends here, so no part of it can move to a second one.
      bottom: equationY + REACH.below * equation.fontSize,
    },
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
  const types = useAliquotTypes(input);
  const tubes = [input.parent, ...input.aliquots];
  const pitch = Math.min(
    WIDEST_PITCH,
    (LAST_TUBE_X - PARENT_X) / input.aliquots.length,
  );
  const tubeXs = tubes.map((_tube, index) => {
    return PARENT_X + index * pitch;
  });
  const getDepth = ({
    kind,
    texts,
  }: Readonly<{ kind: "label" | "id" | "ledger"; texts: string[] }>) => {
    const { fontSize } = types[kind];
    return _getDepth({ role, texts, fontSize, column: ALIQUOT_COLUMNS[kind] });
  };
  return {
    tubeXs,
    ..._getRows({
      types,
      labelDepth: getDepth({ kind: "label", texts: tubes.map(prop("label")) }),
      idDepth: input.showLineage
        ? getDepth({ kind: "id", texts: tubes.map(prop("id")) })
        : undefined,
    }),
    ledger: _getLedger({
      textDepth: getDepth({ kind: "ledger", texts: Object.values(input.copy) }),
      lastTubeX: tubeXs[tubeXs.length - 1],
      label: types.ledger,
      value: types.ledgerValue,
    }),
  };
}
