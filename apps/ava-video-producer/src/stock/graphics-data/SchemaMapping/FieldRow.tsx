import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MappingText } from "./MappingText";
import {
  FIELD_BASELINE,
  FIELD_INSET,
  ROW_HALF_HEIGHT,
  ROW_HEIGHT,
  ROW_INSET,
  ROW_WIDTH,
} from "./SchemaMapping.constants";
import { useFieldRowFit } from "./useFieldRowFit";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  portX: number;
  color: string;
  label: string;
  isPortFirst: boolean;
  index: number;
  frame: number;
  at: number;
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
  index,
  frame,
  at,
}: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SchemaMapping",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const port = <circle cx={portX} cy={y} r={style.dotRadius} fill={color} />;
  const field = isPortFirst ? "target" : "source";
  const fit = useFieldRowFit({ x, y, index, field });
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
      <MappingText
        {...{ frame, index, at }}
        role="field"
        x={x + ROW_INSET + FIELD_INSET}
        y={y + FIELD_BASELINE}
        fit={fit}
      >
        {label}
      </MappingText>
      {isPortFirst ? null : port}
    </>
  );
}
