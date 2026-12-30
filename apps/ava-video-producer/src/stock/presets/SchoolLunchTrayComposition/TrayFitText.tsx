import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { TextSlotIdentity } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitText } from "../../primitives/FitText/FitText";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof FitText>,
  "slotContext" | "fit" | "fontSize"
> &
  Pick<TextSlotIdentity, "slotId" | "fieldPath"> & {
    canvasOffset: { x: number; y: number };
    localContainer?: TextFitContainer;
    fontSizePx: FitTextSize;
    /**
     * The baseline that the lines stand around. `y` is then the highest first
     * baseline.
     */
    middle?: number;
  };

/** The first baseline of a label that stands around a middle one. */
function _getFirstBaseline({
  props: { fontSizePx, maxLines, middle, text, width, y },
  role,
}: Readonly<{ props: Readonly<Props>; role: ResolvedTypeStyle }>): number {
  const layout =
    middle === undefined
      ? undefined
      : getRoomyLabelLayout({
          role,
          fontSize: fontSizePx,
          maxLines,
          text,
          width,
        });
  return middle === undefined || !layout
    ? y
    : Math.max(y, middle - getLastBaselineRise(layout) / 2);
}

function _getTraySlot({
  props,
  role,
}: Readonly<{ props: Readonly<Props>; role: ResolvedTypeStyle }>) {
  const { canvasOffset, localContainer, slotId, fieldPath, fontSizePx } = props;
  return getWrappedSlotFromHint({
    ...props,
    fontSize: fontSizePx,
    item: "school-lunch-tray-composition",
    tokenPath: "text.graphic.data",
    role,
    x: props.x + canvasOffset.x,
    y: props.y + canvasOffset.y,
    normalizeWhitespace: props.normalizeWhitespace ?? false,
    breakLongWords: props.breakLongWords ?? false,
    hint: {
      slotId,
      fieldPath,
      container: localContainer && {
        ...localContainer,
        left: localContainer.left + canvasOffset.x,
        top: localContainer.top + canvasOffset.y,
      },
    },
  });
}

/** Measures translated copy on the canvas and paints it in local space. */
export function TrayFitText(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const y = _getFirstBaseline({ props, role });
  const slot = getSlotWithRoomForSpacing({
    slot: _getTraySlot({ props: { ...props, y }, role }),
    bottom: Infinity,
  });
  const measured = measureSlotForPaint({ collector, slot });
  const { x, color } = props;
  return <PaintedFitText fitted={measured} position={{ x, y }} color={color} />;
}
