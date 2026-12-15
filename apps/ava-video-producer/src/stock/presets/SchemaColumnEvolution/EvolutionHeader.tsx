import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVOLUTION_TABLE } from "./EvolutionTableGeometry.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  x: number;
  expansion: number;
  /** The added header label's fade, 0 until the header has opened. */
  addedLabelOpacity: number;
  accent: string;
};

function _createHeaderFits(x: number, radius: number, hasRoughBox: boolean) {
  const { boxHalfStroke, headerTop, headerHeight, originalWidth, addedWidth } =
    EVOLUTION_TABLE;
  const unsupportedGeometry = hasRoughBox ? "rough-box" : undefined;
  const openingSpace =
    STOCK_TEXT_CANVAS.width - EVOLUTION_TABLE.initialX - originalWidth;
  return {
    existing: {
      slotId: "fields.existingLabel",
      fieldPath: ["fields", "existingLabel"],
      unsupportedGeometry,
      container: {
        left: x,
        top: headerTop,
        width: originalWidth,
        height: headerHeight,
        radius,
        stroke: boxHalfStroke,
      },
    },
    // The label is drawn only once its header has opened, so its bounds lie
    // inside the open header. Their width stays capped at `openingSpace`, the
    // room the canvas leaves at the opening pose.
    added: {
      slotId: "fields.addedLabel",
      fieldPath: ["fields", "addedLabel"],
      unsupportedGeometry,
      bounds: {
        x: x + originalWidth + boxHalfStroke,
        y: headerTop + boxHalfStroke,
        width:
          Math.min(addedWidth - boxHalfStroke, openingSpace) - boxHalfStroke,
        height: headerHeight - 2 * boxHalfStroke,
      },
    },
  } satisfies Record<"existing" | "added", TextFitHint>;
}

/** The additional header opens from the retained field's seam. */
export function EvolutionHeader(props: Readonly<Props>): ReactNode {
  const { input, x, expansion, addedLabelOpacity, accent } = props;
  const { headerTop, headerHeight, originalWidth, addedWidth } =
    EVOLUTION_TABLE;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(tokens.corner.cell);
  const fits = _createHeaderFits(x, radius, tokens.sketch.box.roughness > 0);
  return (
    <g>
      <StockRect
        data-original-header=""
        x={x}
        y={headerTop}
        width={originalWidth}
        height={headerHeight}
        rx={radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <StockRect
        data-added-header=""
        x={x + originalWidth}
        y={headerTop}
        width={addedWidth * expansion}
        height={headerHeight}
        fill={accent}
        fillOpacity={scales.wash(tokens.alpha.wash)}
        stroke={accent}
      />
      <LabelSlots
        labels={[[input.fields.existingLabel, x + 310, 162, 195, 12, 3]]}
        fits={[fits.existing]}
      />
      {addedLabelOpacity > 0 ? (
        <g opacity={addedLabelOpacity}>
          <LabelSlots
            labels={[[input.fields.addedLabel, x + 535, 162, 230, 12, 3]]}
            fits={[fits.added]}
          />
        </g>
      ) : undefined}
    </g>
  );
}
