import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; folioX: number; opening: number; frame: number };
/**
 * The closed cover hides usable contents while retaining the exterior manifest.
 */
export function FolioCover({
  input,
  folioX,
  opening,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isClosed = frame >= 92 && opening === 0;
  const cover = {
    x: folioX,
    y: 198,
    width: 264 * (1 - opening),
    height: input.artifacts.length * 86 + 10,
    rx: scales.corner(tokens.corner.cell),
    fill: tokens.color.elevated,
    stroke: tokens.color.highlight,
    opacity: frame >= 92 ? 1 : 0,
  };
  return (
    <g>
      <StockRect
        data-folio-cover="true"
        data-folio-closed={isClosed ? true : undefined}
        {...cover}
      />
      {isClosed
        ? input.artifacts.map((artifact, index) => {
            return (
              <LabelSlots
                fits={_createCoverFits(index, cover)}
                key={artifact.id}
                labels={[
                  [artifact.label, folioX + 22, 238 + index * 86, 220, 14, 3],
                ]}
              />
            );
          })
        : undefined}
    </g>
  );
}

function _createCoverFits(
  index: number,
  cover: { x: number; y: number; width: number; height: number; rx: number },
): TextFitHint[] {
  return [
    {
      slotId: `artifacts.${index}.cover.label`,
      fieldPath: ["artifacts", index, "label"],
      container: {
        left: cover.x,
        top: cover.y,
        width: cover.width,
        height: cover.height,
        radius: cover.rx,
        stroke: 0.5,
      },
    },
  ];
}
