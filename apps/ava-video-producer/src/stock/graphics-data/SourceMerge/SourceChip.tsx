import { Text } from "../../graphics-common/Text";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Source = SourceMergeInput["sources"][number];
type Props = Readonly<{
  source: Source;
  index: number;
  x: number;
  y: number;
  color: string;
}>;
function useSourceChipDrawing({ x, y, index, color }: Omit<Props, "source">) {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const rect = {
    x: x + 17,
    y: y + 20,
    width: 46,
    height: 46,
    rx: shapes.corner(style.chipRadius),
    fill: color,
    fillOpacity: shapes.wash(style.chipFillAlpha),
    stroke: color,
    strokeOpacity: style.chipStrokeAlpha,
    strokeWidth: shapes.stroke(style.chipStrokeWidth),
  };
  const fit: TextFitHint = {
    slotId: `sources.${index}.kind`,
    fieldPath: ["sources", index, "kind"],
    width: 40,
    classicReference: { fontId: "courier", fontSize: 13, width: 40 },
    container: {
      left: rect.x,
      top: rect.y,
      width: 46,
      height: 46,
      radius: rect.rx,
      stroke: rect.strokeOpacity > 0 ? rect.strokeWidth / 2 : 0,
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
  return { rect, fit };
}
/** The source's kind badge inside its row panel. */
export function SourceChip({ source, index, x, y, color }: Props): ReactNode {
  const { fit, rect } = useSourceChipDrawing({ x, y, index, color });
  return (
    <>
      <StockRect {...rect} />
      <Text
        role="pill"
        x={x + 40}
        y={y + 49}
        fill={color}
        anchor="middle"
        fit={fit}
      >
        {source.kind}
      </Text>
    </>
  );
}
