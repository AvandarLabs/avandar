import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getQueueItemLayoutFromInputAndFrame } from "./getQueueItemLayoutFromInputAndFrame";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./QueueRelief.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  item: Input["items"][number];
  index: number;
  frame: number;
  accent: string;
};

function _createItemContainer(
  x: number,
  y: number,
  radius: number,
): TextFitContainer {
  return { left: x, top: y, width: 220, height: 44, radius, stroke: 0.5 };
}
/** Every supplied item has one persistent, independently seekable token. */
export function QueueItem(props: Readonly<Props>): ReactNode {
  const { input, item, index, frame, accent } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, state, serviceSlot, opacity } =
    getQueueItemLayoutFromInputAndFrame({ motion, input, index, frame });
  const container = _createItemContainer(x, y, scales.corner(5));
  const dataFont = VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId];
  return (
    <g opacity={opacity}>
      <StockRect
        data-item-id={item.id}
        data-state={state}
        data-service-slot={serviceSlot}
        x={x}
        y={y}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.elevated}
        stroke={state === "completed" ? accent : tokens.color.line}
      />
      <circle cx={x + 10} cy={y + 10} r={3} fill={accent} />
      {input.showItemLabels ? (
        <FitText
          fit={{
            slotId: `items.${index}.label`,
            fieldPath: ["items", index, "label"],
            // Classic keeps its authored width and line count.
            container: dataFont.source === "curated" ? container : undefined,
          }}
          text={item.label}
          x={x + 20}
          y={y + 18}
          width={192}
          fontSize={14}
          maxLines={2}
          breakLongWords
          normalizeWhitespace
        />
      ) : undefined}
    </g>
  );
}
