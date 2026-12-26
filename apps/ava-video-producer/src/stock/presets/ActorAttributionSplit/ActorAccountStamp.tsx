import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STAMP_CORNER } from "./attributionShape";
import { AttributionStampLabel } from "./AttributionStampLabel";
import type { ReactNode } from "react";

type Props = {
  label: string;
  slotId: string;
  accountIndex: number;
  canvasOffset: { x: number; y: number };
  strokeColor: string;
};

/** Measures and draws the label inside a moving account stamp. */
export function ActorAccountStamp(props: Readonly<Props>): ReactNode {
  const { label, slotId, accountIndex, canvasOffset, strokeColor } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = {
    left: 0,
    top: 0,
    width: 215,
    height: 60,
    radius: scales.corner(STAMP_CORNER),
    stroke: 0.5,
  };
  return (
    <>
      <StockRect
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={strokeColor}
      />
      <AttributionStampLabel
        canvasOffset={canvasOffset}
        text={label}
        x={12}
        y={22}
        width={190}
        fontSizePx={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
        slotId={slotId}
        fieldPath={["accounts", accountIndex, "label"]}
        localContainer={container}
      />
    </>
  );
}
