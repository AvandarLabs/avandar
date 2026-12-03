import { Text } from "../../graphics-common/Text";
import { StockRect } from "../../primitives/StockRect";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  StockTextRectangle,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { ReactNode } from "react";

type Source = SourceMergeInput["sources"][number];
type Props = Readonly<{
  source: Source;
  chip: StockTextRectangle;
  color: string;
  textSlot: SingleLineTextSlot;
}>;
/** The source's kind badge inside its row panel. */
export function SourceChip({
  source,
  chip,
  color,
  textSlot,
}: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <StockRect
        x={chip.x}
        y={chip.y}
        width={chip.width}
        height={chip.height}
        rx={shapes.corner(style.chipRadius)}
        fill={color}
        fillOpacity={shapes.wash(style.chipFillAlpha)}
        stroke={color}
        strokeOpacity={style.chipStrokeAlpha}
        strokeWidth={shapes.stroke(style.chipStrokeWidth)}
      />
      <Text
        role="pill"
        x={textSlot.x}
        y={textSlot.y}
        fill={color}
        anchor="middle"
        fit={getFitFromSlot(textSlot)}
      >
        {source.kind}
      </Text>
    </>
  );
}
