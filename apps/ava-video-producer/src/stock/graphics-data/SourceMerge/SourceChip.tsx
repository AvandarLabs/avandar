import { StockRect } from "../../primitives/StockRect";
import { getStrokeInsetFromPaint } from "../../textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MergeText } from "./MergeText";
import { useMergeLines } from "./useMergeLines";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Source = SourceMergeInput["sources"][number];
type Props = Readonly<{
  source: Source;
  index: number;
  frame: number;
  at: number;
  x: number;
  y: number;
  color: string;
}>;
type ChipDrawing = { rect: ComponentProps<typeof StockRect>; fit: TextFitHint };

function useSourceChipDrawing({
  x,
  y,
  index,
  color,
}: Pick<Props, "x" | "y" | "index" | "color">): ChipDrawing {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { chip } = useMergeLines();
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
    strokeWidth: chip,
  };
  const fit: TextFitHint = {
    slotId: `sources.${index}.kind`,
    fieldPath: ["sources", index, "kind"],
    classicReference: { fontId: "courier", fontSize: 13, width: 40 },
    container: {
      left: rect.x,
      top: rect.y,
      width: 46,
      height: 46,
      radius: rect.rx,
      stroke: getStrokeInsetFromPaint({
        inset: rect.strokeWidth / 2,
        opacity: rect.strokeOpacity,
        color: rect.stroke,
      }),
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
  return { rect, fit };
}
/** The source's kind badge inside its row panel. */
export function SourceChip({
  source,
  index,
  x,
  y,
  color,
  frame,
  at,
}: Props): ReactNode {
  const { fit, rect } = useSourceChipDrawing({ x, y, index, color });
  return (
    <>
      <StockRect {...rect} />
      <MergeText
        {...{ frame, index, at }}
        role="pill"
        x={x + 40}
        y={y + 49}
        fill={color}
        anchor="middle"
        fit={fit}
      >
        {source.kind}
      </MergeText>
    </>
  );
}
