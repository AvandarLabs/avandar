import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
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
    localContainer: TextFitContainer;
    fontSizePx: FitTextSize;
  };

/** Measures translated copy on the canvas and paints it in local space. */
export function AttributionStampLabel(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = _getStampSlot(props, role);
  const measured = measureSlotForPaint({ collector, slot });
  const positionedSlot = { ...slot, x: props.x, y: props.y };
  const fill = props.color ?? role.color;
  const text =
    measured?.profile === "classic" ? (
      <ClassicFitText
        fitted={{ ...measured, slot: positionedSlot }}
        color={fill}
      />
    ) : measured ? (
      <GenericFitText
        fitted={{ ...measured, slot: positionedSlot }}
        color={fill}
        slotId={props.slotId}
      />
    ) : null;
  return <g>{text}</g>;
}

function _getStampSlot(props: Readonly<Props>, role: ResolvedTypeStyle) {
  const { canvasOffset, localContainer, slotId, fieldPath, fontSizePx } = props;
  return getWrappedSlotFromHint({
    ...props,
    fontSize: fontSizePx,
    item: "actor-attribution-split",
    tokenPath: "text.graphic.data",
    role,
    x: props.x + canvasOffset.x,
    y: props.y + canvasOffset.y,
    normalizeWhitespace: props.normalizeWhitespace ?? false,
    breakLongWords: props.breakLongWords ?? false,
    hint: {
      slotId,
      fieldPath,
      container: {
        ...localContainer,
        left: localContainer.left + canvasOffset.x,
        top: localContainer.top + canvasOffset.y,
      },
    },
  });
}
