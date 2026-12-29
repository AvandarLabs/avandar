import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithOpenLines } from "../../../primitives/LabelInRoom/getTypeStyleWithOpenLines";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getChartLabelSlot } from "./getChartLabelSlot";
import { getMeasuredSizeFromSize } from "./getMeasuredSizeFromSize";
import { getSizeFromRooms } from "./getSizeFromRooms";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { TextFitCollector } from "../../../textFit/textFit.types";
import type {
  ChartLabelFit,
  ChartLabelRoom,
  GetChartLabelRoom,
} from "./chartLabels.types";

/**
 * The data size of every theme that ships, and the size the chart sets its
 * labels in there. A theme that asks for any other size gets that one.
 */
const BASELINE = { data: 12, label: 14 } as const;

/** Measures one label at the type size it is painted in. */
function _measureLabel({
  room,
  role,
  fontSize,
  collector,
}: Readonly<{
  room: ChartLabelRoom;
  role: ResolvedTypeStyle;
  fontSize: number;
  collector: TextFitCollector | undefined;
}>): ChartLabelFit | undefined {
  const { bottom } = room;
  const measuredSize = getMeasuredSizeFromSize(fontSize) ?? BASELINE.label;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getChartLabelSlot({
      room,
      role,
      fontSize: measuredSize,
      item: collector?.item,
    }),
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, role: getTypeStyleWithRoom({ slot, bottom }) },
  });
  return fitted && { fitted, scale: fontSize / measuredSize };
}

/**
 * Measures labels that share one type size, in the theme's data type. They
 * have the size of that type as far as they have room. Their lines never run
 * into each other, whatever line height a theme names. A label is undefined
 * when preflight has recorded that it does not fit.
 */
export function useChartLabels({
  getRooms,
  baselineSize = BASELINE.label,
}: Readonly<{
  getRooms: readonly GetChartLabelRoom[];
  /** The size in the themes that ship, for a label larger than the others. */
  baselineSize?: number;
}>): Array<ChartLabelFit | undefined> {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const role = getTypeStyleWithOpenLines(data);
  const labelSize =
    data.fontSize === BASELINE.data ? BASELINE.label : data.fontSize;
  const fontSize = getSizeFromRooms({
    getRooms,
    role,
    askedSize: (labelSize * baselineSize) / BASELINE.label,
    roomySize: baselineSize,
  });
  return getRooms.map((getRoom) => {
    return _measureLabel({
      room: getRoom(fontSize),
      role,
      fontSize,
      collector,
    });
  });
}
