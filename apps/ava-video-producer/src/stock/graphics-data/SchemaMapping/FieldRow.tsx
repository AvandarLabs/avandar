import { Text } from "../../graphics-common/Text";
import { StockRect } from "../../primitives/StockRect";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ROW_HALF_HEIGHT,
  ROW_HEIGHT,
  ROW_INSET,
  ROW_WIDTH,
} from "./SchemaMapping.constants";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  portX: number;
  color: string;
  label: string;
  isPortFirst: boolean;
  textSlot: SingleLineTextSlot;
};
/**
 * A field row's card, port dot, and name. A target row draws its port before
 * its name and a source row after it, so each keeps its legacy paint order.
 */
export function FieldRow({
  x,
  y,
  portX,
  color,
  label,
  isPortFirst,
  textSlot,
}: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SchemaMapping",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const port = <circle cx={portX} cy={y} r={style.dotRadius} fill={color} />;
  return (
    <>
      <StockRect
        x={x + ROW_INSET}
        y={y - ROW_HALF_HEIGHT}
        width={ROW_WIDTH}
        height={ROW_HEIGHT}
        rx={shapes.corner(style.fieldRadius)}
        fill={tokens.color.elevated}
      />
      {isPortFirst ? port : null}
      <Text
        role="field"
        x={textSlot.x}
        y={textSlot.y}
        fit={getFitFromSlot(textSlot)}
      >
        {label}
      </Text>
      {isPortFirst ? null : port}
    </>
  );
}
